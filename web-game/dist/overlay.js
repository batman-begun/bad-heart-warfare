import {detonate,plumes,clearPlumes} from './plumes.js'
import {wrap} from './sim.js'
const tau=Math.PI*2,rand=Math.random
const sparks=[]
let kick=0,red=0,flash=0,trails=[],fire=[],texts=[],W,H,c,ratio
const set=(x,y,r,col)=>{c.fillStyle=col;c.beginPath();c.arc(x,y,r,0,tau);c.fill()}
function line(x,y,X,Y,color,size=1){c.strokeStyle=color;c.lineWidth=size;c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.stroke()}
function glow(x,y,r,col){
 const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,col);g.addColorStop(1,'transparent');set(x,y,r,g)
}
function label(txt,x,y,color,size=13){c.font='bold '+size+'px monospace';c.textAlign='center';c.lineWidth=3;c.strokeStyle='#07161ccc';c.strokeText(txt,x,y);c.fillStyle=color;c.fillText(txt,x,y)}
function arrow(x,y,a,col){
 c.save();c.translate(x,y);c.rotate(a);c.beginPath();c.moveTo(10,0);c.lineTo(-6,-7);c.lineTo(-3,0);c.lineTo(-6,7);c.closePath();c.fillStyle=col;c.strokeStyle='#341f15';c.lineWidth=1.5;c.stroke();c.fill();c.restore()
}
function burst(e,n,color){
 const x=e.x,y=e.y
 for(let i=0;i<n;i++){let a=rand()*tau,s=(rand()*210+30)*(n>10?1:.37)
 sparks.push({x,y,u:s*Math.cos(a),v:s*Math.sin(a),t:.12+rand()*.48,color})}
}
export const fx={
 resize(canvas,w,h){W=w;H=h;ratio=Math.min(1.75,devicePixelRatio);canvas.width=w*ratio;canvas.height=h*ratio;c=canvas.getContext('2d',{willReadFrequently:true});c.setTransform(ratio,0,0,ratio,0,0)},
 reset(){clearPlumes();kick=red=flash=0;sparks.length=trails.length=fire.length=texts.length=0},
 event(kind,e,run,low){
 if(kind==='shot'){kick=low?0:run.wi===0?.45:1;flash=low?0:.07;trails.push({t:0,i:run.wi,x:e?.x??W/2,y:e?.y??H/2})}
 if(kind==='hurt'){red=.34;if(!low)kick=.85;if(e?.visible)trails.push({t:0,i:-1,x:e.x,y:e.y})}
 if(e?.visible&&kind==='hit')burst(e,6,'#ffdd94')
 if(kind==='explosion')detonate(e,run,low)
 if(e?.visible&&kind==='explosion'){
 texts.push({x:e.x,y:e.y-e.radius,t:0,txt:'+'+(e.score+Math.min(100,(run.combo-1)*10))})
 }
 },
 get kick(){return kick},
 draw(run,dt,auto,low){
 c.clearRect(0,0,W,H);kick=Math.max(0,kick-dt*8);flash=Math.max(0,flash-dt);red=Math.max(0,red-dt)
 const x=W/2,y=H/2,gun=run.gun,pick=run.target(W,H,auto)
 const fog=c.createRadialGradient(x,y,H*.26,x,y,Math.max(W,H)*.61);fog.addColorStop(0,'transparent');fog.addColorStop(1,red>0?'rgba(235,30,0,'+red*2+')':run.shield?'#149acc88':'#030e185e');c.fillStyle=fog;c.fillRect(0,0,W,H)
 if(!low&&run.wave>=9)for(let i=0;i<100;i++){let a=(i*39.9+run.clock*140)%W,b=(i*98+run.clock*700)%H;line(a,b,a+3,b+13,'#bbe2ff66')}
 atmosphere(run,low);plumes(c,run,dt,W,H,low)
 let left=0,right=0
 for(let e of run.foes){
 if(!e.identified)continue
 let a=wrap(e.angle-run.yaw),warning=e.rush?e.dive>.7:e.ready&&e.attack<.8
 let col=e.stunned?'#68e6ff':warning?'#ff5738':'#ff9b57'
 if(!e.visible){
 if(Math.abs(a)<.31){arrow(x,e.y<y?84:H-72,e.y<y?-tau/4:tau/4,col)}
 else if(a>0)right++;else left++
 continue
 }
 let n=e===pick,u=e.x,v=e.y-e.radius*.89-10
 if(n)col='#8fffd1'
 if(e.hit>0)glow(u,e.y,26,'#ffdb84')
 if(e.hp<e.maxHp||n||warning){
 line(u-16,v,u+16,v,'#08111c',5);line(u-16,v,u-16+32*e.hp/e.maxHp,v,col,3)
 }else arrow(u,v,Math.PI/2,col)
 if(warning)label('!',u,v-6,'#ffb644',16)
 }
 for(const side of [-1,1]){
 let num=side===1?right:left;if(!num)continue
 let px=side===1?W-22:22
 arrow(px,y,side===1?0:Math.PI,'#ff8c3c');label(num,px,y+24,'white')
 }
 for(let i=trails.length;i--;){let z=trails[i],a=z.t+=dt
 if(a>.13){trails.splice(i,1);continue}
 c.globalAlpha=1-a/.13
 let col=z.i===4?'#69fff7':z.i===5?'#a1cbff':z.i===-1?'#ff4a23':'#ff9e29'
 let v=z.i===-1?H*.92:H*.718
 line(x,v,z.x,z.y,col,z.i>=4?7:3);line(x,v,z.x,z.y,'#ffffdb',1.5);c.globalAlpha=1
 }
 if(flash){c.save();c.globalCompositeOperation='lighter';glow(x,H*.72,H*.168,run.wi===4?'#aaffff':'#ff962c');glow(x,H*.702,H*.06,'#fff6c3');c.restore()}
 for(let i=sparks.length;i--;){let p=sparks[i];p.t-=dt;if(p.t<=0){sparks.splice(i,1);continue}
 p.x+=p.u*dt;p.y+=p.v*dt;p.v+=164*dt;line(p.x,p.y,p.x-p.u*.046,p.y-p.v*.046,p.color,2)}
 for(let i=texts.length;i--;){let p=texts[i];p.t+=dt;if(p.t>.82){texts.splice(i,1);continue}c.globalAlpha=1-p.t;label(p.txt,p.x,p.y-40*p.t,'#ffd574',17);c.globalAlpha=1}
 // Top-down radar, relative to current direction
 const R=Math.min(53,Math.max(31,H*.094)),cx=W-R-20,cy=R+64
 set(cx,cy,R,'#07191bbd')
 c.strokeStyle='#9ee3d679';c.lineWidth=1
 for(let r of [.52,1]){c.beginPath();c.arc(cx,cy,R*r,0,tau);c.stroke()}
 for(let a of [-.7,.7])line(cx,cy,cx+R*Math.sin(a),cy-R*Math.cos(a),'#bce7d48c')
 set(cx,cy,3,'#98f4df')
 for(let e of run.foes){if(e.scale<.34)continue;let a=e.angle-run.yaw,r=R*Math.min(.92,.14+e.dist/119);set(cx+r*Math.sin(a),cy-r*Math.cos(a),e.air?2.8:2.4,e.air?'#ffb43e':'#ff5c3c')}
 const color=pick?'#73ffbf':'#ffffff',s=11+kick*6
 c.lineCap='round'
 for(let i=0;i<4;i++){let a=i*Math.PI/2,u=Math.cos(a),v=Math.sin(a)
 for(let j=0;j<2;j++)line(x+u*5,y+v*5,x+u*(s+6),y+v*(s+6),j?color:'#081620c9',j?1.8:4)}
 set(x,y,1.7,color)
 if(run.warm>0){c.strokeStyle='#ffc15c';c.lineWidth=3;c.beginPath();c.arc(x,y,23,-tau/4,-tau/4+tau*run.warm/(gun.lockS||gun.chargeS));c.stroke()}
 if(gun.over||gun.reload>0)label(gun.over?'COOLING':'RELOAD',x,y+45,'#ffb45b')
 else if(pick)label(pick.name.toUpperCase().replace('-INSPIRED',''),x,y+40,'#fff',12)
 if(run.combo>=3)label('×'+run.combo,x+47,y-32,'#ffdb79',18)
 if(run.shield||run.emp)label((run.shield?'SHIELD ':'EMP ')+Math.ceil(run.shield||run.emp),x,H*.78,'#91f9ff')
 }
}

function atmosphere(run,low){
 const t=run.clock,f=H*.5/Math.tan((W<H?39:24)*Math.PI/180)
 const h=H*.5+f*Math.tan(run.pitch)
 c.save()
 if(!low){
 // Wind carries ash, orange sparks and smoke along the industrial coastline.
 for(let a of [-.73,.48,2.75,-2.46]){
 let l=wrap(a-run.yaw)
 if(Math.abs(l)>1.31)continue
 let u=W*.5+Math.tan(l)*f,v=h-.013*f
 let s=f*.016
 glow(u,v,s*2.6,'#ff7920bf');glow(u,v,s*.8,'#ffce79')
 for(let j=0;j<22;j++){
 let p=(j/22+t*.095)%1,x=u+s*(p*p*5+Math.sin(22*p+t)*.56),y=v-s*p*8
 c.globalAlpha=(1-p)*.64
 glow(x,y,s*(1.1+p*2.3),p<.115?'#ff8534':'#181920')
 }
 c.globalAlpha=1
 }
 for(let j=0;j<36;j++){
 let x=((t*(6+j%19)+j*151-run.yaw*f)%W+W)%W,y=H-(t*12+j*97)%H
 c.fillStyle=j%6?'#1615155a':'#ffb250ae';c.fillRect(x,y,j%6?1.6:2.5,1.4)
 }
 }
 for(const e of run.foes){
 if(!e.visible||e.scale<.08)continue
 let s=e.px*e.scale,x=e.x,y=e.y+e.center*s
 if(e.parachute>0){
 c.save();c.translate(x,y);c.scale(s*e.parachute,s*e.parachute)
 const grad=c.createLinearGradient(0,-10,0,-6);grad.addColorStop(0,'#b2aca0');grad.addColorStop(1,'#38404a')
 for(let i=-3;i<3;i++){
 c.fillStyle=i===0?'#bd5929':grad;c.beginPath();c.moveTo(i,-7)
 c.quadraticCurveTo(i*.6,-10+Math.abs(i)*.46,0,-10)
 c.quadraticCurveTo((i+1)*.6,-10+Math.abs(i+1)*.46,i+1,-7)
 c.quadraticCurveTo(i+.5,-7.45,i,-7);c.fill()
 line(i,-7,0,-1.6,'#151615',.035)
 }
 line(3,-7,0,-1.6,'#151615',.035);c.restore()
 }
 if(e.firing>.01&&!low)glow(x,e.y,s*3.4*e.firing/.24,'#ffce68')
 if(low||!e.identified)continue
 if(e.sea){
 for(let side of [-1,1])for(let j=0;j<8;j++){
 let p=(j/8+t*.93)%1;c.globalAlpha=.62*(1-p);glow(x+side*(1.7+5*p)*s,y-p*.72*s,s*1.8,'#d8fcff')}
 }else if(!e.air&&e.throttle>.25&&!e.parachute&&!e.stunned&&!e.id.startsWith('inf')){
 for(let j=0;j<10;j++){
 const p=(j*.1+t*.71)%1
 c.globalAlpha=.53*(1-p);glow(x+(j%2?1:-1)*(e.r*.75+p*1.91)*s,y-s*(.12+1.6*p),s*(.7+p*2.15),'#e3c6a1')
 }
 }else if(e.id.startsWith('jet')){
 let side=Math.sign(e.turn)||1
 for(let n=1;n<=2;n++)line(x-side*s*4,e.y+n*s*.4,x-side*s*14,e.y+s*n*.57,'#c2d4e575',s*.13)
 }
 c.globalAlpha=1
 if(e.hp/e.maxHp<.49&&e.maxHp>77){
 for(let j=0;j<9;j++){let p=(t*.71+j/9)%1
 c.globalAlpha=.71*(1-p);glow(x+p*p*s*3,e.y-s*4*p,(1+p)*s,p<.17?'#ff963b':'#13171d')}
 c.globalAlpha=1
 }
 }
 c.restore()
}
