import * as T from './three.module.js'
let seed=4851
const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
const canvas=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h})
// Worn panel atlas, with small scratches, recessed joints, rivets and oil stains.
const panel=canvas(512,512),g=panel.getContext('2d')
g.fillStyle='#e2e4e7';g.fillRect(0,0,512,512)
for(let j=0;j<512;j+=128)for(let i=0;i<512;i+=256){
 g.fillStyle=rand()>.55?'#343c4919':'#fff3';g.fillRect(i,j,256,128)
 g.strokeStyle='#485261';g.lineWidth=2;g.strokeRect(i,j,256,128);g.strokeStyle='#ffffffcc';g.lineWidth=1;g.strokeRect(i+2,j+2,252,124)
 for(let x of [i+8,i+248])for(let y of [j+8,j+120]){g.fillStyle='#fff';g.fillRect(x-2,y-1,5,5);g.fillStyle='#55585b';g.fillRect(x-2,y-2,5,4)}
}
for(let j=0;j<5500;j++){
 g.fillStyle=rand()>.51?'#fff7':'#2e212214';g.fillRect(rand()*512,rand()*512,1+rand()**8*30,.5+rand()*1.5)
}
const rough=g.getImageData(0,0,512,512)
for(let j=0;j<rough.data.length;j+=4){
 const v=42*(rand()-.5)
 for(let k=0;k<3;k++)rough.data[j+k]+=v
}
g.putImageData(rough,0,0)
const map=new T.CanvasTexture(panel);map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=2
const armor=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,map,bumpMap:map,bumpScale:.012,metalness:.27,roughness:.54})
export function weather(obj){
 obj.traverse(n=>{
 if(!n.isMesh)return
 const g=n.geometry,p=g.attributes.position,b=g.attributes.normal
 if(!g.attributes.uv){
 const uv=new Float32Array(2*p.count)
 for(let i=0;i<p.count;i++){
 const x=Math.abs(b.getX(i)),y=Math.abs(b.getY(i)),z=Math.abs(b.getZ(i))
 uv[2*i]=(x>y&&x>z?p.getZ(i):p.getX(i))*.47+.35
 uv[2*i+1]=(y>x&&y>z?p.getZ(i):p.getY(i))*.94+.17
 }
 g.setAttribute('uv',new T.BufferAttribute(uv,2))
 }
 n.material=armor;n.castShadow=true;n.receiveShadow=true
 })
 return obj
}
export function scuff(c,gun=false){
 const w=c.canvas.width,h=c.canvas.height
 c.save();c.globalCompositeOperation='source-atop'
 c.globalAlpha=gun?.14:.075
 c.drawImage(panel,0,0,w,h)
 c.globalAlpha=1
 let shade=c.createLinearGradient(0,h,w,h*.24)
 shade.addColorStop(0,'#0309169a');shade.addColorStop(.51,'#10182324');shade.addColorStop(.8,'#ffc1760a');shade.addColorStop(1,'#ffd5a27a')
 c.fillStyle=shade;c.fillRect(0,0,w,h)
 c.restore()
}
// Harbor silhouette rendered once for the panorama.
export const port=canvas(6144,368)
const ctx=port.getContext('2d')
function line(ax,ay,bx,by,s){ctx.beginPath();ctx.lineWidth=s;ctx.moveTo(ax,ay);ctx.lineTo(bx,by);ctx.stroke()}
function crane(x,y,h,sign){
 ctx.save();ctx.translate(x,y);ctx.scale(sign*h/100,h/100);ctx.fillStyle=ctx.strokeStyle='#333944'
 line(-14,0,0,-70,6);line(14,0,0,-70,6);line(-8,-38,8,-38,4);line(0,-61,0,-105,5)
 ctx.fillRect(-11,-82,24,13);ctx.fillRect(-35,-77,24,12)
 line(-32,-70,100,-101,4);line(0,-105,86,-98,1.3);line(-32,-70,0,-105,1)
 line(95,-100,95,-55,1);ctx.fillRect(92,-55,6,4)
 ctx.fillStyle='#ffad59';ctx.fillRect(0,-106,3,3);ctx.restore()
}
for(let layer=0;layer<3;layer++){
 for(let i=0;i<670;i++){
 let x=rand()*6144,h=(rand()**4*58+4)*(layer===2?.53:1),w=9+rand()*48,y=303+rand()*5
 let a=x/6144*Math.PI*2
 if(Math.abs(Math.sin(a))>.84||Math.abs(Math.sin(a))<.37)continue
 ctx.fillStyle=['#8a7973','#5a5960','#3e444b'][layer];ctx.fillRect(x,y-h,w,h+6)
 if(rand()<.14){ctx.fillRect(x+3,y-h*1.7,4,h*.73);ctx.fillStyle='#ff9d5c';ctx.fillRect(x+3,y-h*1.7,3,1)}
 if(rand()>.64){ctx.fillStyle='#ffba69';for(let j=4;j<w;j+=6)ctx.fillRect(x+j,y-h+5,2,1.45)}
 }
}
for(const [x,h,s] of [[524,107,1],[671,81,-1],[2356,122,1],[3836,112,-1],[5556,116,-1],[5650,74,1]])crane(x,305,h,s)
ctx.globalCompositeOperation='destination-in'
let fade=ctx.createLinearGradient(0,278,0,315);fade.addColorStop(0,'#fff');fade.addColorStop(1,'transparent');ctx.fillStyle=fade;ctx.fillRect(0,0,6144,368)
export function portMesh(){
 const map=new T.CanvasTexture(port);map.colorSpace=T.SRGBColorSpace
 const obj=new T.Mesh(new T.CylinderGeometry(382,382,144,128,1,true),new T.MeshBasicMaterial({map,side:T.BackSide,transparent:true,fog:false,depthWrite:false,opacity:.81}))
 obj.scale.x=-1;obj.material.side=T.DoubleSide;obj.position.y=50;obj.rotation.y=Math.PI;obj.renderOrder=-2;return obj
}
