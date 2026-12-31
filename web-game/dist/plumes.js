// The actual terrain and the FX share a camera. Particles use the original
// detonation position instead of the reticle, including after a 360° turn.
const bursts=[]
const tau=Math.PI*2,{sin,cos,abs,sqrt}=Math
const sat=x=>Math.max(0,Math.min(x,1))
const smooth=x=>x*x*(3-2*x)
let state=2035
function rnd(){state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296}
const cells=Float32Array.from({length:16384},rnd)
function noise(x,y){
 const u=Math.floor(x),v=Math.floor(y),i=u&127,j=(u+1)&127,a=(v&127)<<7,b=((v+1)&127)<<7
 const s=smooth(x-u),t=smooth(y-v)
 return (cells[a+i]*(1-s)+cells[a+j]*s)*(1-t)+(cells[b+i]*(1-s)+cells[b+j]*s)*t
}
const N=112, sprites=[]
function tile(){
 const el=document.createElement('canvas')
 el.width=el.height=N
 return el
}
// Generate fractal density, derive a normal along the sun direction, then
// bake scattering and flame colors using the same field for a soft transition.
function bake(seed){
 const density=new Float32Array(N*N),heat=new Float32Array(N*N)
 for(let j=0,k=0;j<N;j++)for(let i=0;i<N;i++,k++){
   let x=i/N*2-1,y=j/N*2-1
   const r=sqrt(x*x+y*y)
   if(r>1)continue
   let u=seed+1.88*x,v=seed*.71+1.88*y
   u+=.7*noise(v+3.1,u)
   v+=.7*noise(u,v+2.4)
   let a=.55,n=0,ridges=0
   for(let q=0;q<6;q++){
     let m=noise(u,v)-.5
     n+=m*a
     ridges+=(.25-abs(m))*a
     const w=1.63*u-1.23*v
     v=1.23*u+1.63*v;u=w;a*=.58
   }
   density[k]=sat((.72-r+n*.86+ridges*.27)*1.9)*sat((1-r)*8)
   heat[k]=sat(.95-r+.92*n+1.66*ridges)
 }
 const frames=[]
 // dense smoke, flame, beige dust, seawater mist
 for(let type=0;type<4;type++){
   const el=tile(),ctx=el.getContext('2d'),im=ctx.createImageData(N,N),d=im.data
   for(let j=1;j<N-1;j++)for(let i=1;i<N-1;i++){
     const k=j*N+i,p=k*4,f=density[k]
     if(!f)continue
     const slope=density[k+N-1]-density[k-N+1]
     const rim=sat(.86-f*.88+slope*1.38+(.5-j/N)*.21)
     const light=rim*rim*.88+.14*heat[k]
     if(type===1){
       const h=heat[k]
       d[p]=100+300*h;d[p+1]=12+274*h*h;d[p+2]=3+226*h**5
       d[p+3]=255*sat(f*1.98)*sat(h*3.8+.22)
     }else{
       if(type===0){
         d[p]=19+115*light;d[p+1]=22+89*light;d[p+2]=28+65*light
       }else if(type===2){
         d[p]=119+120*light;d[p+1]=91+103*light;d[p+2]=70+90*light
       }else{
         d[p]=130+121*light;d[p+1]=158+99*light;d[p+2]=170+87*light
       }
       d[p+3]=255*sat(1.42*f)
     }
   }
   ctx.putImageData(im,0,0)
   frames.push(el)
 }
 sprites.push(frames)
}
function warm(){
 if(sprites.length>=4)return
 bake(13.37+sprites.length*11.19)
 if(sprites.length<4)setTimeout(warm,70)
}
if(typeof document!=='undefined')setTimeout(warm,220)

export function clearPlumes(){bursts.length=0}

export function detonate(e,run,low=false){
 if(!sprites.length)bake(13.37)
 const soft=e.id.startsWith('inf-'),small=e.id.startsWith('drone-')||e.id==='ugv-dog'||e.id==='ugv-crawler'
 const scale=soft?.67:small?1.04:e.sea?1.08:e.air?1.04:1.14
 const size=Math.max(.88,Math.min(5.6,e.r*scale))
 const heavy=!soft&&!small,life=soft?1.55:small?2.95:e.air?4.3:6.9
 const b={x:e.pos.x,z:e.pos.z,y:e.pos.y+(soft?.84:e.center),base:e.pos.y,
   air:e.air,sea:e.sea,soft,heavy,size,age:0,life:low?life*.64:life,lobes:[],bits:[]}
 const count=low?4:heavy?14:soft?4:8
 for(let j=0;j<count;j++){
   const angle=j*2.39996+rnd()*.65,offset=j?(rnd()*.59+.28):0
   b.lobes.push({x:cos(angle)*offset,y:sin(angle)*offset,z:rnd()-.5,
     delay:j?(j/count)**2*(heavy?.49:.24):0,seed:Math.floor(rnd()*sprites.length),
     s:j?.58+rnd()*.75:1.53,spin:rnd()*1.1-.55,phase:rnd()*tau,
     velocity:.52+rnd()*.73})
 }
 if(!low)for(let j=0;j<(soft?8:heavy?42:22);j++){
    const angle=rnd()*tau,speed=.97+4.8*rnd(),dark=j%6===1
    b.bits.push({x:cos(angle)*speed,z:sin(angle)*speed,y:(e.air?rnd()-.46:rnd())*6,
      s:.35+rnd(),dark,life:dark?1.2+rnd()*.6:.25+rnd()*(heavy?1.16:.72)})
 }
 bursts.push(b)
 if(bursts.length>10)bursts.shift()
}

const point={x:0,y:0,d:0}
let cy,sy,cp,sp,f,cx,mid
function project(x,y,z){
 const ahead=x*sy-z*cy,up=y-6.5,depth=up*sp+ahead*cp
 if(depth<.8)return null
 const d=point.d=f/depth
 point.x=cx+d*(x*cy+z*sy);point.y=mid-d*(up*cp-ahead*sp)
 return point
}
function puff(c,frame,x,y,r,h,angle,alpha){
 if(alpha<.015||r<.6||x+r<0||x-r>cx*2||y+h<0||y-h>mid*2)return
 c.globalAlpha=sat(alpha)
 if(angle){
   c.save();c.translate(x,y);c.rotate(angle)
   c.drawImage(frame,-r,-h,2*r,2*h);c.restore()
 }else c.drawImage(frame,x-r,y-h,2*r,2*h)
}
function bloom(c,x,y,r,a){
 if(a<.015)return
 const g=c.createRadialGradient(x,y,0,x,y,r)
 g.addColorStop(0,'#ffffdc');g.addColorStop(.16,'#ffcc64df')
 g.addColorStop(.43,'#ff6d1680');g.addColorStop(1,'#ff5d0500')
 c.globalCompositeOperation='lighter'
 c.globalAlpha=sat(a);c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2)
 c.globalCompositeOperation='source-over'
}
function paint(c,b,low,lite){
 const {x,y,z,size,age:t,life,soft,heavy,air,sea}=b
 let pos=project(x,y,z)
 if(!pos)return
 const X=pos.x,Y=pos.y,unit=size*pos.d
 if(X<-6*unit||X>2*cx+6*unit||Y<-3*unit||Y>2*mid+8*unit)return
 const span=Math.min(heavy?mid*.33:mid*.22,unit),frac=t/life,
       expansion=1-Math.exp(-t*9),drift=low?.2:1
 const opacity=(heavy?.89:.68)*(1-smooth(sat((frac-.17)/.83)))
 const many=low||lite||span<10
 const n=many?Math.min(4,b.lobes.length):b.lobes.length
 if(!air&&t<2.35){
   const ground=project(x,b.base,z)
   if(ground){
     const Y0=ground.y,stretch=1-Math.exp(-t*3)
     c.globalAlpha=.38*(1-sat(t/2.3))
     c.fillStyle=sea?'#cde7ed':'#281b18'
     c.beginPath();c.ellipse(X,Y0,span*(.4+stretch*1.44),span*.18,0,0,tau);c.fill()
     for(let i=0;i<Math.min(n,8);i++){
       const a=b.lobes[i],offset=a.x*stretch*2.4
       const r=span*a.s*(.47+.68*stretch)
       const lift=sea?Math.max(0,t*(2.9+a.z)-2.1*t*t):.12*stretch
       puff(c,sprites[a.seed][sea?3:2],X+span*offset,Y0-span*(lift+a.z*.26),r,r*(sea?.79:.41),a.spin*.35,opacity*.82*(1-sat(t/2.35)))
     }
   }
 }
 for(let i=n-1;i>=0;i--){
   const a=b.lobes[i],u=t-a.delay
   if(u<0)continue
   const age=u/life,roll=drift*sin(u*1.47+a.phase)
   const spread=drift*(.9+age*.94)*(1-Math.exp(-u*7))
   const rise=drift*(u*.61+sqrt(u)*.39)*a.velocity
   const p=project(x+size*(a.x*spread+.7*age*age+age*.87+.17*roll),y+size*(rise+Math.max(air?-1:0,a.y)*spread),z+size*(a.z*spread+.6*age))
   if(!p)continue
   const r=span*a.s*(.37+.72*(1-Math.exp(-u*4))+.72*age)
   const angle=a.spin*(.31+u*.84)*drift
   puff(c,sprites[a.seed][soft?2:0],p.x,p.y,r,r*(1.004+roll*.14),angle,opacity*sat(u*6.4))
 }
 if(t<(heavy?1.78:.96)&&!soft){
   for(let i=0;i<n;i++){
     const a=b.lobes[i],u=t-a.delay,duration=(heavy?.81:.51)*a.velocity
     if(u<0||u>duration)continue
     let progress=u/duration
     const bloat=1-Math.exp(-u*13),sx=a.x*expansion,sy=(air?a.y:Math.max(-.22,a.y))*expansion
     const r=span*a.s*(.46+bloat*.62)*(1-progress*.72)
     const px=X+span*sx,py=Y-span*(sy+u*a.velocity)
     puff(c,sprites[a.seed][1],px,py,r,r*(1+progress*.48),a.phase+a.spin*u*2,(low?.55:1)*(1-progress**2))
   }
   if(!low)bloom(c,X,Y-span*t*.71,span*(1.12+expansion*.96),.46*sat(1-t/.69)+.49*sat(1-t/.17))
 }
 if(low)return
 if(!air&&heavy&&t>.53&&t<3.1){
   const a=b.lobes[0]
   const r=span*(.7+sin(t*27)*.08)
   puff(c,sprites[a.seed][1],X,Y,r,r*(1+cos(t*17)*.13),sin(4*t)*.2,.86*sat(1-t/3.1))
 }
 if(t>1.8)return
 const drag=(1-Math.exp(-t*2.4))/2.4
 for(let j=0;j<b.bits.length;j+=many?3:1){
   const a=b.bits[j]
   if(t>a.life)continue
   const h=y+size*(a.y*drag-1.98*t*t)
   if(!air&&h<b.base)continue
   const p=project(x+size*a.x*drag,h,z+size*a.z*drag)
   if(!p)continue
   const x1=p.x,y1=p.y,scale=Math.min(3,Math.max(.65,p.d*size*.023))*a.s
   const line=project(x+size*a.x*(drag-.03/(1+5*t)),h-size*(a.y*Math.exp(-t*2.4)-3.96*t)*.03,z+size*a.z*(drag-.03/(1+5*t)))
   if(!line)continue
   c.globalAlpha=sat((a.life-t)*4)
   c.strokeStyle=a.dark?'#211d1c':sea&&j%2?'#f8fffd':t>.26?'#ff821c':'#ffe791'
   c.lineWidth=scale*(a.dark?2:1)
   c.beginPath();c.moveTo(x1,y1);c.lineTo(line.x,line.y);c.stroke()
   if(a.dark&&t<.58&&!many){
     const r=span*(.13+.19*t)
     puff(c,sprites[j%sprites.length][0],line.x,line.y,r,r,0,.68)
   }
 }
}

export function plumes(c,run,dt,W,H,low=false){
 if(!bursts.length)return
 cx=W*.5;mid=H*.5;cy=cos(run.yaw);sy=sin(run.yaw);cp=cos(run.pitch);sp=sin(run.pitch)
 f=mid/Math.tan((W<H?39:24)*Math.PI/180)
 c.save()
 for(let i=bursts.length-1;i>=0;i--){
   let b=bursts[i]
   if((b.age+=dt)>b.life){bursts.splice(i,1);continue}
   b.depth=b.x*sy-b.z*cy
 }
 bursts.sort((a,b)=>b.depth-a.depth)
 for(let i=0;i<bursts.length;i++)paint(c,bursts[i],low,bursts.length>4&&i<bursts.length-3)
 c.restore()
}
