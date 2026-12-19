import {weather,scuff,port,portMesh} from './finish.js'
import {shore} from './maneuvers.js'
const sand=new Image();sand.src='./shore.webp'
import * as T from './three.module.js'
import {model} from './models.js'
import {mergeGeometries} from './merge.js'
const pi=Math.PI, tau=pi*2, cos=Math.cos,sin=Math.sin, clamp=T.MathUtils.clamp
const rng=(()=>{let a=55;return ()=>((a=Math.imul(a,1664525)+1013904223>>>0)/4294967296)})()
function texture(size,paint){
 const c=document.createElement('canvas');c.height=c.width=size;paint(c.getContext('2d'),size)
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;return t
}
function groundMap(){
 return texture(1024,(c,s)=>{
 c.fillStyle='#9d8d77';c.fillRect(0,0,s,s)
 for(let i=0;i<8000;i++){
 let w=1+rng()**5*118
 c.fillStyle=rng()>.5?'#50433812':'#e4ca9914'
 c.beginPath();c.ellipse(rng()*s,rng()*s,w,w*(.1+rng()*.45),rng()*.7,0,tau);c.fill()
 }
 for(let i=0;i<18000;i++){let r=.5+rng()**6*4,x=rng()*s,y=rng()*s;c.fillStyle='#231b1540';c.fillRect(x,y,r*1.8,r);c.fillStyle='#edd5b456';c.fillRect(x,y,r*1.2,r*.4)}
 const pix=c.getImageData(0,0,s,s);for(let i=0;i<pix.data.length;i+=4){let v=(rng()-.5)*40;for(let j=0;j<3;j++)pix.data[i+j]+=v}c.putImageData(pix,0,0)
 })
}
const sky=new Image();sky.src='./sky.webp'
const d=new T.Vector3()
function bake(list,mat){
 const geos=list.map(([shape,c,x,y,z,w,h,l,a=0,b=0,r=0])=>{
 const g=shape.index?shape.toNonIndexed():shape.clone();g.deleteAttribute('uv')
 g.scale(w,h,l);g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(a,b,r,'YXZ')));g.translate(x,y,z)
 const rgb=new Float32Array(g.attributes.position.count*3),col=new T.Color(c)
 for(let i=0;i<rgb.length;i+=3)col.toArray(rgb,i)
 g.setAttribute('color',new T.BufferAttribute(rgb,3));return g})
 return new T.Mesh(mergeGeometries(geos),mat||new T.MeshLambertMaterial({vertexColors:true,side:2}))
}
const box=new T.BoxGeometry(),cyl=new T.CylinderGeometry(.5,.5,1,12),rock=new T.DodecahedronGeometry(.5)
function decor(){
 const arr=[]
 for(let i=0;i<650;i++){
 let a=rng()*tau,dist=10+rng()*Math.min(73,shore(a)-12),x=sin(a)*dist,z=-cos(a)*dist,s=rng()**3*(dist>54?2.1:.52)+.05
 arr.push([rock,[0x646159,0x706955,0xa99c7a,0x817966][i%4],x,-.01,z,s,s*.59,s*.87,rng(),a])
 if(i%3===0)for(let j=0;j<6;j++)arr.push([box,0x807549,x,.1,z,.04,.4+rng()*.4,.08,rng(),j,rng()-.5])
 }
 for(let side of [-1,1])for(let end of [-1,1]){
 for(let j=0;j<50;j++){
 const z=23+j*2,x=z*(1.02+rng()*.17)
 arr.push([rock,0x4c4641,side*x,-1,end*z,5+rng()*9,3+rng()*6,6+rng()*7,rng(),rng(),rng()])
 }
 for(let j=0;j<7;j++){
 const z=23+j*7,x=side*(z*.9+3)
 arr.push([box,0x575553,x,.5,z*end,1.15,1,3.4,0,.8*side*end],[box,0xdeb057,x,.99,z*end,1.17,.12,1,0,.8*side*end])
 }
 }
 for(let i=0;i<25;i++){
 let a=i*tau/25
 arr.push([box,0x4c514c,7*sin(a),.85,-7*cos(a),1.72,1.7,.67,0,-a],[box,0x272d2f,7*sin(a),1.73,-7*cos(a),1.78,.12,.77,0,-a])
 }
 let m=bake(arr);m.castShadow=m.receiveShadow=true;return m
}
function cannon(index){
 const parts=[],steel=0x404c51, black=0x161c20, silver=0x728187, gold=0xe78630
 const body=(color,...p)=>parts.push([box,color,...p])
 const round=(color,x,y,z,r,h)=>parts.push([cyl,color,x,y,z,r,h,r,pi/2])
 body(black,0,0,0,1.34,.85,1.9);body(steel,0,.24,.08,1.28,.5,1.8)
 for(let s of [-1,1]){body(black,s*.66,.04,.06,.18,.6,1.7);body(silver,s*.53,.38,0,.12,.27,1.36);for(let j=0;j<6;j++)body(black,s*.54,.52,-.6+j*.19,.14,.055,.08)}
 body(gold,0,.495,.18,.9,.015,.105)
 for(let k=0;k<7;k++)body(black,0,.504,-.75+k*.104,.6,.03,.058)
 for(let side of [-1,1]){
 body(steel,side*.46,.49,-.07,.26,.09,1.24)
 body(black,side*.41,.54,-.21,.093,.018,.74)
 for(let j=0;j<5;j++)body(j<3?0x20dbe3:0x438190,side*.41,.553,-.5+.091*j,.065,.013,.055)
 for(let j=0;j<4;j++)body(silver,side*.57,.55,-.51+.284*j,.039,.02,.04)
 body(black,side*.248,.52,-.21,.035,.044,.66)
 }
 if(index===0){
 for(let j=0;j<6;j++){let a=tau*j/6;round(steel,sin(a)*.246,cos(a)*.246,-2.02,.196,2.65)}
 for(let z of [-.85,-1.15,-2.58,-2.8])round(black,0,0,z,.825,.15)
 round(silver,0,0,-2.68,.83,.04)
 }else if(index===1){round(steel,0,0,-2,.54,3.1);for(let j=0;j<8;j++)round(black,0,0,-1-j*.13,.74,.07);round(black,0,0,-3.33,.7,.59);round(gold,0,0,-3.08,.74,.055)}
 else if(index<=3){for(let side of [-1,1])for(let j=0;j<(index===2?1:2);j++){let x=.36*side,y=j*.49;round(steel,x,y,-1.5,.66,2.4);round(black,x,y,-2.63,.7,.15);round(gold,x,y,-2.45,.68,.08)}}
 else{for(let s of [-1,1]){body(steel,.29*s,0,-2,.32,.6,2.9);body(index===4?0x29e8ed:gold,.29*s,.31,-2,.07,.03,2.7);for(let j=0;j<6;j++)body(black,.29*s,0,-1.2-j*.3,.39,.63,.073)}}
 return bake(parts,new T.MeshPhongMaterial({vertexColors:true,specular:0x64676a,shininess:16}))
}
export function makeWorld(canvas){
 const scene=new T.Scene(),cam=new T.PerspectiveCamera(49,1,.08,620),view=new T.Scene(),gunCam=new T.PerspectiveCamera(50,1,.1,30)
 const gl=canvas.getContext('webgl2',{antialias:true,alpha:false})
 let renderer,sea,skyMesh,gun,ctx,light,blast,glint,after=0,origin,qualityMode
 const guns=[],units=new Map(),pool={},shadows=[],shade=new T.MeshBasicMaterial({transparent:true,opacity:.66,depthWrite:false,map:texture(64,c=>{let g=c.createRadialGradient(32,32,0,32,32,32);g.addColorStop(0,'#000');g.addColorStop(.6,'#000b');g.addColorStop(1,'#0000');c.fillStyle=g;c.fillRect(0,0,64,64)})}),plane=new T.PlaneGeometry(1,1)
 if(gl){
 renderer=new T.WebGLRenderer({canvas,context:gl,antialias:true});renderer.autoClear=false;renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap
 blast=new T.PointLight(0xff7724,0,31);scene.add(blast)
 glint=new T.PointLight(0xffb463,0,5);glint.position.set(.15,-.45,-4.8);view.add(glint)
 scene.fog=new T.FogExp2(0xc2c1b0,.0048);scene.background=new T.Color(0x596d74)
 let map=new T.TextureLoader().load('./sky.webp');map.colorSpace=T.SRGBColorSpace
 skyMesh=new T.Mesh(new T.SphereGeometry(410,80,40),new T.MeshBasicMaterial({map,side:1,fog:false}));skyMesh.rotation.y=-.18;skyMesh.position.y=32;scene.add(skyMesh,portMesh())
 for(const group of [scene,view]){let sun=new T.DirectionalLight(0xffdeb3,2.85);sun.position.set(82,54,-43);group.add(new T.HemisphereLight(0xd2e9ff,0xbe8860,1.73),sun)
 let rim=new T.DirectionalLight(0xa3d9ff,1.06);rim.position.set(-28,15,37);group.add(rim)
 if(group===scene){light=sun;light.castShadow=true;light.shadow.mapSize.set(1024,1024);Object.assign(light.shadow.camera,{left:-72,right:72,bottom:-72,top:72,near:1,far:223});light.shadow.camera.updateProjectionMatrix();light.shadow.normalBias=.055;light.shadow.bias=-.00022;light.shadow.radius=2}}
 const ground=new T.CircleGeometry(1,256);let pos=ground.attributes.position
 for(let i=1;i<pos.count;i++){let x=pos.getX(i),y=pos.getY(i),s=shore(Math.atan2(x,y));pos.setXY(i,x*s,y*s);ground.attributes.uv.setXY(i,.5+x*s/18,.5+y*s/18)}
 const soil=new T.TextureLoader().load('./shore.webp');soil.colorSpace=T.SRGBColorSpace;soil.wrapS=soil.wrapT=T.RepeatWrapping;soil.anisotropy=4
 const floor=new T.Mesh(ground,new T.MeshStandardMaterial({map:soil,bumpMap:soil,bumpScale:.12,roughness:.77,color:0xfff8eb}));floor.rotation.x=-pi/2;floor.receiveShadow=true
 scene.add(floor,decor())
 const water=texture(512,(c,s)=>{c.fillStyle='#2c5965';c.fillRect(0,0,s,s);for(let i=0;i<3600;i++){c.fillStyle=rng()>.55?'#a5d3d340':'#06223850';c.fillRect(rng()*s,rng()*s,5+rng()*48,rng()*3)}});water.repeat.set(13,27)
 sea=new T.Mesh(new T.PlaneGeometry(735,735),new T.MeshPhongMaterial({map:water,bumpMap:water,bumpScale:.23,specular:0xe2b89f,shininess:38}));sea.rotation.x=-pi/2;sea.position.y=-.28;sea.receiveShadow=true;scene.add(sea)
 }else ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:true})
 let W,H,ratio
 function resize(w,h,quality){
 W=w;H=h;ratio=Math.min(devicePixelRatio,quality==='low'?1:quality==='high'?2:1.45,Math.sqrt(2900000/(W*H)))
 cam.aspect=gunCam.aspect=w/h;cam.fov=w/h<1?78:48;cam.updateProjectionMatrix();gunCam.updateProjectionMatrix()
 if(!gl&&quality==='low')ratio=Math.min(.85,ratio);if(gl){qualityMode=quality;renderer.shadowMap.enabled=quality!=="low";renderer.setPixelRatio(ratio);renderer.setSize(w,h,false)}else{canvas.width=w*ratio;canvas.height=h*ratio;ctx.setTransform(ratio,0,0,ratio,0,0)}
 }
 function place(run){
 cam.position.set(0,6.5,0);cam.rotation.set(run.pitch,-run.yaw,0,'YXZ');cam.updateMatrixWorld()
 for(let e of run.foes){
 let v=e.pos;d.set(v.x,v.y+e.center,v.z);d.project(cam)
 e.x=(d.x+1)*W*.5;e.y=(1-d.y)*H*.5;e.visible=d.z>0&&d.z<1&&e.x>0&&e.x<W&&e.y>0&&e.y<H
 e.px=H*.5*cam.projectionMatrix.elements[5]/Math.max(1,Math.hypot(v.x,v.y+e.center-6.5,v.z))
 e.radius=Math.max(12,e.px*e.r*e.scale)
 }
 }
 function draw(run,time,kick){
 place(run)
 if(!gl){fallback(ctx,run,W,H,time,kick);return}
 for(const [id,n] of units)if(!run.foes.some(e=>e.uid===id&&e.id===n.key)){scene.remove(n.obj,n.shadow);shadows.push(n.shadow);(pool[n.key]??=[]).push(n.obj);units.delete(id)}
 for(const e of run.foes){
 if(!units.has(e.uid)){
 let obj=pool[e.id]?.pop()||weather(model(e.id)),shadow=shadows.pop()||new T.Mesh(plane,shade)
 shadow.rotation.x=-pi/2;scene.add(obj,shadow);units.set(e.uid,{obj,shadow,key:e.id})}
 let {obj,shadow}=units.get(e.uid),{x,y,z}=e.pos
 obj.position.set(x,y,z);obj.rotation.set(e.nose,-e.angle+e.turn,e.roll,'YXZ')
 obj.scale.setScalar(e.size*e.scale);obj.scale.y*=e.crouch||1
 if(!e.stunned)obj.userData.animate?.(e.id.startsWith('inf')||e.id==='ugv-dog'?e.runTime+Math.min(e.eta,e.age):time)
 shadow.visible=e.parachute<.02&&e.scale>.25;shadow.position.set(x-(e.air?y*.8:0),e.sea?-.25:.035,z+(e.air?y*.42:0));shadow.scale.set(e.r*3.1*e.scale,e.r*2.6*e.scale,1)
 }
 if(origin&&after>time){blast.position.copy(origin);blast.position.y+=2;blast.intensity=260*(after-time)}
 else blast.intensity=0
 glint.intensity=kick*6
 let storm=run.wave>=9,dusk=run.wave>=6
 skyMesh.material.color.set(storm?0x9aa8bd:dusk?0xffceb6:0xffffff)
 light.intensity=storm?1.9:dusk?3.2:4.1;scene.fog.color.set(storm?0x556374:dusk?0x99796b:0x7c8388)
 sea.material.map.offset.y=time*.025
 if(gun!==guns[run.wi]||!gun){if(gun)view.remove(gun);gun=guns[run.wi]??=weather(cannon(run.wi));view.add(gun)}
 gun.position.set(0,-1.21-run.switchTime*1.65,-2.04+kick*.18)
 gun.rotation.x=.043+kick*.035;renderer.clear();renderer.render(scene,cam);renderer.clearDepth();renderer.render(view,gunCam)
 }
 return {draw,place,resize,gl:!!gl,flash(e,t){origin={...e.pos};after=t+.53}}
}
// Rasterize the same authored model geometry into a sprite for browsers without WebGL2.
const atlas=new Map()
function sprite(e){
 const frame=e.stunned||e.crouch<1?0:Math.floor(e.age*13)%(e.id.startsWith('heli')||e.id.startsWith('inf')||e.id==='ugv-dog'||e.id.startsWith('drone')?5:1),key=e.id+frame
 if(atlas.has(key))return atlas.get(key)
 const m=model(e.id),c=document.createElement('canvas');c.width=384;c.height=320
 m.userData.animate(frame*.111);m.rotation.set(e.id==="drone-delta"?-.41:e.id.startsWith("jet")?-.35:.18,e.id.startsWith("jet")?1.1:.41,0);m.updateMatrixWorld()
 let faces=[],pts=[],v=new T.Vector3(),col=new T.Color(),ctx=c.getContext('2d')
 m.traverse(n=>{if(!n.geometry)return
 const g=n.geometry,index=g.index?.array,p=g.attributes.position
 for(let j=0;j<(index?.length||p.count);j+=3){let a=[];for(let k=j;k<j+3;k++){v.fromBufferAttribute(p,index?index[k]:k).applyMatrix4(n.matrixWorld);a.push(v.clone())}
 if(g.attributes.color)col.fromBufferAttribute(g.attributes.color,index?index[j]:j);else col.copy(n.material.color)
 let norm=a[1].clone().sub(a[0]).cross(a[2].clone().sub(a[0])).normalize()
 faces.push([a,col.clone().multiplyScalar(.45+Math.abs(norm.dot(new T.Vector3(.93,.72,-.34)))).getStyle(),a.reduce((s,t)=>s+t.z,0)])}})
 const s=(e.id.startsWith("heli")?84:e.id.startsWith("jet")?95:132)*e.size/e.r;ctx.translate(192,160+e.center*s/e.size);ctx.scale(s,-s);for(let [a,color] of faces.sort((a,b)=>a[2]-b[2])){ctx.beginPath();a.forEach(p=>ctx.lineTo(p.x,p.y));ctx.closePath();ctx.fillStyle=color;ctx.fill()}
 scuff(ctx);atlas.set(key,c);return c
}
const barrels=[]
function gunSprite(i){
 if(barrels[i])return barrels[i]
 const c=document.createElement('canvas');c.width=900;c.height=440
 const g=c.getContext('2d'),obj=cannon(i),verts=obj.geometry.attributes.position,colors=obj.geometry.attributes.color,faces=[]
 obj.position.set(0,-1.21,-2.04);obj.rotation.x=.043;obj.updateMatrixWorld()
 for(let j=0;j<verts.count;j+=3){
 let v=[0,1,2].map(k=>new T.Vector3().fromBufferAttribute(verts,j+k).applyMatrix4(obj.matrixWorld))
 const n=v[1].clone().sub(v[0]).cross(v[2].clone().sub(v[0])).normalize()
 if(n.dot(v[0])>=0)continue
 const color=new T.Color().fromBufferAttribute(colors,j).multiplyScalar(.48+Math.max(0,n.dot(new T.Vector3(.39,.82,.31)))*1.31)
 faces.push([v,color.getStyle(),v.reduce((a,p)=>a+p.z,0)])
 }
 g.lineWidth=1
 for(let [v,color] of faces.sort((a,b)=>a[2]-b[2])){
 g.fillStyle=g.strokeStyle=color;g.beginPath()
 for(let p of v)g.lineTo(450-1072*p.x/p.z,20+1072*p.y/p.z)
 g.closePath();g.fill();g.stroke()
 }
 scuff(g,true);barrels[i]=c;return c
}
let dirt
const surface=document.createElement('canvas')
function causeway(c,w,h,f,horizon,yaw){
 const width=Math.max(480,Math.min(1280,Math.ceil(w))),height=Math.min(1024,Math.ceil(h*1.38))
 if(surface.width!==width||surface.height!==height||dirt!==sand&&sand.naturalWidth){
 surface.width=width;surface.height=height
 dirt=sand.naturalWidth?sand:groundMap().image
 const b=surface.getContext('2d')
 let grad=b.createLinearGradient(0,0,0,height*.53)
 grad.addColorStop(0,'#c2aaa0');grad.addColorStop(1,'#15131d')
 b.fillStyle=grad;b.fillRect(0,0,width,height);b.globalAlpha=.87
 for(let y=0;y<height;y+=2){
 let z=6.5*f*height/(h*1.38*Math.max(1,y)),sy=Math.floor((z*42)%1000),tw=Math.round(Math.min(width*2.4,Math.max(40,24*f/z*width/w)))
 for(let x=0;x<width;x+=tw)b.drawImage(dirt,0,sy,1024,Math.min(24,2+z*z*13/f),x,y,tw+.25,2.3)
 }
 b.globalAlpha=1
 let mist=b.createLinearGradient(0,0,0,height*.115);mist.addColorStop(0,'#a59589f2');mist.addColorStop(1,'#a9aba800');b.fillStyle=mist;b.fillRect(0,0,width,height)
 }
 const offset=-((yaw/tau*5+5)%1)*w
 c.drawImage(surface,offset,horizon,w+.25,h*1.38);c.drawImage(surface,offset+w,horizon,w+.25,h*1.38)
}
const debris=Array.from({length:660},()=>({a:rng()*tau,d:8+60*rng(),s:rng()**3*.55+.08})).sort((a,b)=>b.d-a.d)
let lastYaw=20,lastPitch=20
const terrain=document.createElement('canvas')
function fallback(output,r,w,h,t,kick){
 let c=output
 if(terrain.width!==w||terrain.height!==h||Math.abs(r.yaw-lastYaw)>.002||Math.abs(lastPitch-r.pitch)>.002||!sand.complete||!sky.complete||r.clock<.75){
 if(terrain.width!==w||terrain.height!==h){terrain.width=w;terrain.height=h}
 c=terrain.getContext('2d',{alpha:false,willReadFrequently:true})
 lastYaw=r.yaw;lastPitch=r.pitch

 const f=h*.5/Math.tan((w<h?39:24)*pi/180),horizon=h*.5+f*Math.tan(r.pitch),L=Math.max(f*tau,w*2.3),offset=-((r.yaw/tau+.6)%1+1)%1*L
 c.imageSmoothingQuality='low';c.fillStyle='#466272';c.fillRect(0,0,w,h)
 // Crop first so mobile software compositors never rescale entire panoramas.
 function strip(img,left,top,dx,dy){
 const x=Math.max(0,left),y=Math.max(0,top),a=Math.min(w,left+dx)-x,b=Math.min(h,top+dy)-y
 if(a<=0||b<=0)return
 const sx=img.width/dx,sy=img.height/dy
 c.drawImage(img,(x-left)*sx,(y-top)*sy,a*sx,b*sy,x,y,a+.5,b+.5)
 }
 if(sky.naturalWidth)for(let i=0;i<2;i++)strip(sky,offset+i*L,horizon-.53*L/2,L,L/2)
 const portWidth=tau*f
 for(let i=-1;i<=1;i++)strip(port,w/2+(i-r.yaw/tau)*portWidth,horizon-portWidth*300/6144,portWidth,portWidth*368/6144)
 const edge=horizon+f*.017
 c.save();c.beginPath();c.moveTo(0,h)
 for(let x=0;x<=w+28;x+=28){let a=Math.atan((x-w*.5)/f);c.lineTo(x,horizon+6.5*f/(shore(a+r.yaw)*cos(a)))}
 c.lineTo(w,h);c.closePath();c.clip()
 if(edge<h){
 causeway(c,w,h,f,horizon,r.yaw)
 for(const q of debris){
 let a=q.a-r.yaw,z=q.d*cos(a)
 if(z<1)continue
 let x=w*.5+f*Math.tan(a),y=horizon+6.5*f/z,s=q.s*f/z
 if(x<-s||x>w+s||y>h+s)continue
 c.fillStyle='#2e282470';c.beginPath();c.ellipse(x-s*.4,y,s*1.2,s*.24,0,0,tau);c.fill()
 c.fillStyle='#62574c';c.beginPath();c.moveTo(x-s*.65,y);c.lineTo(x-s*.34,y-s*.5);c.lineTo(x+s*.34,y-s*.44);c.lineTo(x+s*.65,y);c.fill()
 c.fillStyle='#ccb391';c.fillRect(x-s*.28,y-s*.5,s*.55,s*.12)
 }
 let light=c.createLinearGradient(0,0,w,h*.5);light.addColorStop(0,'#07162475');light.addColorStop(.6,'#ba907008');light.addColorStop(1,'#ffbc7161');c.fillStyle=light;c.fillRect(0,edge,w,h)
 const mist=c.createLinearGradient(0,edge,0,edge+f*.12);mist.addColorStop(0,'#9e9287c0');mist.addColorStop(1,'#a49c9300');c.fillStyle=mist;c.fillRect(0,edge,w,h)
 }
 c.restore()
 }
 c=output;c.drawImage(terrain,0,0,w,h)
 for(const e of [...r.foes].sort((a,b)=>b.dist-a.dist))if(e.visible){
 let a=e.px*e.r*e.scale/144,rad=144*a
 const y=e.y+e.px*(e.center*e.scale+e.pos.y),x=e.x
 if(!e.air&&e.parachute<.05){
 c.save();c.translate(x-rad*.16,y);c.scale(1,.217)
 const contact=c.createRadialGradient(0,0,0,0,0,rad*1.44);contact.addColorStop(0,e.sea?'#ffffffbb':'#0a0a0bef');contact.addColorStop(.62,e.sea?'#fff5':'#0d0b0da3');contact.addColorStop(1,'transparent');c.fillStyle=contact;c.fillRect(-rad*1.45,-rad*1.45,rad*2.9,rad*2.9);c.restore()
 if(!e.sea&&rad>6){
 const shade=c.createLinearGradient(x-rad*2.8,y,x,y);shade.addColorStop(0,'#14101420');shade.addColorStop(1,'#0c1016b8')
 c.fillStyle=shade;c.beginPath();c.moveTo(x+rad*.7,y);c.lineTo(x-rad*1.3,y+rad*.4);c.lineTo(x-rad*2.74,y+rad*.2);c.lineTo(x-rad*1.84,y);c.closePath();c.fill()}
 }
 c.save();c.translate(x,e.y);c.rotate(-e.roll);c.globalAlpha=clamp(1.17-e.dist/500,.42,1)
 if(e.id.startsWith("jet")?Math.sin(e.turn)<0:e.side<0)c.scale(-1,1)
 const squat=e.crouch||1
 if(rad<2.3){c.fillStyle='#11171c';c.fillRect(-rad,-rad*.53,rad*2,rad*1.06)}
 else c.drawImage(sprite(e),-192*a,-160*a*squat+(1-squat)*e.px*e.center,384*a,320*a*squat)
 c.restore()
 }
 c.drawImage(gunSprite(r.wi),w*.5-h*.45,h*(.56+kick*.028+r.switchTime*.45),h*.9,h*.44)
}
