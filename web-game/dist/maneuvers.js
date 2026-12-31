// Cinematic, compressed distances. The causeway spans the front arc,
// adjacent channels lead from the horizon to the seawall.
const {sin,cos,atan2,hypot,PI,exp}=Math
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x))
const smooth=v=>{v=clamp(v);return v*v*(3-2*v)}
const mix=(a,b,t)=>a+(b-a)*t
export const shore=a=>{
 const side=1-Math.abs(Math.cos(a))
 return 38+330*(1-smooth((side-.21)/.17))
}
export function approach(e,r){
 const id=e.id,jet=id.startsWith('jet'),heli=id.startsWith('heli'),foot=id.startsWith('inf'),drop=id==='inf-airdrop',heavy=id==='armor-mbt'||id==='armor-guard'
 const side=e.base<0?-1:1
 if(e.sea)e.base=side*(1.14+r.rnd()*.68)
 else if(!e.air&&!drop&&Math.abs(e.base)>.62)e.base=side*(Math.abs(e.base)>2.12?PI-r.rnd()*.59:.17+r.rnd()*.45)
 // Separate coincident arrivals on the same lane.
 for(let n=0;n<7&&r.foes.some(q=>q.air===e.air&&Math.abs(q.base-e.base)<.105&&q.age<4);n++){
 if(e.sea)e.base=side*(1.17+r.rnd()*.68)
 else if(!e.air)e.base=(r.rnd()*2-1)*.60
 else if(e.uid>3)e.base+=(r.rnd()-.5)*.37
 }
 if(drop)e.base=clamp(e.base,-1.2,1.2)
 if(r.wave===1&&e.uid<=3)e.base=[0,-.235,.264,.015][e.uid]
 e.cruise=jet?23:heli?15+4*r.rnd():id==='drone-fpv'?4:id==='drone-delta'?12:10+9*r.rnd()
 e.far=jet?380:e.air?328:e.sea?334:299
 e.near=jet?110:e.sea?98:drop?31:heavy?52:foot?47:e.rush?67:58
 e.eta=(r.wave===1&&e.uid<=3?[0,5.8,4.8,5.1][e.uid]:jet?2.7:heli?5.2:e.rush?3.4:e.sea?6:foot?7.5:5.8)+r.rnd()*.68
 e.variant=r.rnd()*2*PI;e.side=r.rnd()<.5?-1:1;e.age=0;e.reaction=0
 e.attack=heavy?1.4:1.15+r.rnd()*2.5;e.stage='inbound';e.firing=0;e.slow=0
 e.dive=0;e.swerve=0;e.alert=0;e.runTime=0;e.throttle=0;e.parachute=drop?1:0
 moveUnit(e,0,r)
}
export function moveUnit(e,dt,run){
 const id=e.id,jet=id.startsWith('jet'),heli=id.startsWith('heli'),foot=id.startsWith('inf'),drop=id==='inf-airdrop',heavy=id==='armor-mbt'||id==='armor-guard',dog=id==='ugv-dog'
 const t=e.age+=dt,u=t/e.eta,k=t-e.eta,side=e.side,p=e.variant
 const prevX=e.pos.x,prevZ=e.pos.z,prevY=e.pos.y
 e.scale=.035+.965*smooth(u*2.45);e.identified=u>.61;e.inbound=k<0
 e.firing=Math.max(0,e.firing-dt);e.slow=Math.max(0,e.slow-dt)
 let a=e.base,d=e.near,h=e.air?e.cruise:e.sea?-.2:0,roll=0,pitch=0,turn=0,ready=k>=0,stage='inbound'
 // A perspective approach keeps silhouettes moving instead of snapping between LODs.
 if(k<0){
 const f=clamp(u)
 d=e.far/(1+(e.far/e.near-1)*(.5*f+.5*f*f))
 if(e.air){a+=side*(1-f)*.075;h+=((jet?40:heli?27:14)*(1-f));roll=.13*side*(1-f);pitch=.07}
 if(drop){h=46*(1-f)+5;a=e.base*.42+.05*sin(4*f)}
 if(e.sea)h+=.21*sin(t*1.6)
 e.throttle=1
 }else if(jet){
 // Continuous loop with two fast passes, climbing arcs and banking.
 const w=id==='jet-fighter'?.45:.33,q=k*w,s=sin(q),c=cos(q)
 const lateral=side*(31*s+12*s*s),forward=110*c
 d=hypot(forward,lateral);a+=atan2(lateral,forward)
 h=19+13*c*c-9*c*Math.exp(-k*1.2);roll=-side*(.14+.7*c*c);pitch=.14*sin(q*2)
 stage=Math.abs(c)<.52?'flyby':'bank';ready=stage==='flyby';e.throttle=1
 }else if(e.rush){
 const fpv=id==='drone-fpv',span=e.sea?6.7:fpv?4.6:6.3,v=clamp(k/span)
 stage=v<.45?'approach':'dive'
 d=mix(e.near,e.sea?39:7,.54*v+.46*v*v)
 if(e.sea){a+=side*.082*sin(v*6);h+=sin(t*3)*.26}
 else if(fpv){h=mix(4,6.5,v)+sin(v*PI)*sin(11*v)*1.8;a+=side*.16*sin(v*8);roll=.44*cos(v*8)*side}
 else{h=mix(e.cruise,6.5,smooth((v-.43)/.57))+3.7*sin(v*PI);a+=side*.165*sin(v*PI);pitch=.32*smooth((v-.42)/.34)-.13;roll=side*.32*sin(v*6)}
 e.dive=v;e.throttle=1
 }else if(heli){
 let scout=id==='heli-scout',transport=id==='heli-transport',s=k*(scout?.81:transport?.34:.52),slide=sin(s)
 stage=Math.abs(cos(s))<.44?'hover':'strafe'
 d=e.near-(1-exp(-k*.48))*(transport?6:18)+5*sin(s*.72)
 a+=side*slide*(scout?.49:transport?.26:.31)
 h+=sin(s*1.8)*1.7-(transport?8*smooth(k/6):3*smooth(k/4))
 roll=side*.21*cos(s);pitch=.064*sin(s*1.4);turn=-roll
 e.throttle=Math.abs(cos(s))
 }else if(e.air){
 const fixed=id==='drone-wing',s=k*(fixed?.38:.72)
 stage=fixed?'orbit':'survey';a+=side*(fixed?s:.25*sin(s));d-=12*(1-exp(-k))+(fixed?7:3)*sin(s)
 h+=2*sin(s*1.41);roll=side*(fixed?.36:.14*cos(s));turn=fixed?side*1.25:0;e.throttle=fixed?1:.3
 }else if(e.sea){
 const patrol=id==='naval-patrol',s=k*.33
 stage=patrol?'patrol':'landing';d-=(1-exp(-.23*k))*(patrol?31:51)
 a+=side*(patrol?.132:.038)*sin(s);roll=.075*sin(t*2);pitch=.05*cos(t*2.3);h+=.25*sin(t*1.6)
 turn=patrol?side*.95*cos(s):.08*sin(s);e.throttle=patrol?.8:exp(-.23*k)
 }else{
 if(drop){h=5*(1-smooth(k/2));a=e.base*.42+.05*sin(4+Math.min(k,2));e.parachute=1-smooth((k-1.5)/.5);ready=k>2}
 const beat=(k+p)% (heavy?6:foot?3.7:4.5),running=beat<(heavy?2.7:foot?2.1:3.3)
 const under=e.slow>0
 e.throttle=(dog?1:running?1:0)*(under?.45:1)
 if(drop&&k<2||heavy&&e.attack<.68)e.throttle=0
 e.runTime+=dt*e.throttle
 let mobile=dog||id==='ugv-crawler'||id==='ugv-wheeled'||id==='armor-light'
 const edge=heavy?31:foot?17:mobile?15:25
 d=edge+(e.near-edge)*exp(-e.speed*e.runTime/(e.near-edge)*1.52)
 const width=mobile?.22:foot?.095:.042
 a+=side*width*(sin(e.runTime*(dog?1.25:mobile?.69:.36)+p)-sin(p))
 a=Math.abs(a)<1.6?clamp(a,-.64,.64):Math.sign(a)*clamp(Math.abs(a),PI-.64,PI+.64)
 if(dog)h+=.14*Math.abs(sin(e.runTime*8))
 stage=under?'react':running?'advance':foot?'crouch':'hold'
 turn=side*(heavy?.22:mobile?.52:.31)*cos(e.runTime*.64+p);e.crouch=foot&&!drop&&(!running||under)?.71:1
 if(heavy&&e.attack<.7)turn*=.45
 }
 // A hit provokes a short bank, sidestep or braking reaction with a smooth recovery.
 if(e.reaction>0){
 e.reaction=Math.max(0,e.reaction-dt)
 const push=sin(e.reaction*PI/1.2)
 a+=side*push*(e.sea?.018:heavy?.012:e.air?.082:.052)
 if(e.air){roll+=side*.21*push;h+=1.9*push}
 }
 // Avoid piling up. A vehicle with a clear path keeps its line.
 if(e.identified&&!jet&&!e.rush&&e.parachute<.01){
 let steer=0
 for(const q of run.foes){
 if(q===e||!q.identified||q.domain!==e.domain||Math.abs(d-q.dist)>e.r+q.r+2||Math.abs(h-q.pos.y)>5)continue
 const delta=atan2(sin(a-q.angle),cos(a-q.angle)),gap=(e.r+q.r+1)/d
 if(Math.abs(delta)<gap)steer+=(delta<0?-1:1)*(gap-Math.abs(delta))*(q.r>e.r?1:.54)
 }
 e.swerve+=clamp(clamp(steer,-.16,.16)-e.swerve,-dt*.19,dt*.19)
 a+=e.swerve
 }
 if(!e.sea&&!e.air&&e.parachute<.01){
 if(Math.abs(a)<1.58)a=clamp(a,-.64,.64)
 else a=Math.sign(a)*clamp(Math.abs(a),PI-.64,PI+.64)
 }
 if(e.sea)a=Math.sign(a)*clamp(Math.abs(a),1.02,2.06)
 if(!e.inbound&&e.air&&!e.rush&&!jet&&e.hp<e.maxHp*.5){
 e.alert=Math.min(1,e.alert+dt*.6)
 h+=4*e.alert;d+=9*e.alert;stage='breakaway'
 }
 if(!e.inbound&&heavy&&e.attack<.68){e.throttle=0;stage='hold'}
 e.angle=a;e.dist=d;e.pos.x=sin(a)*d;e.pos.z=-cos(a)*d;e.pos.y=h
 if(jet&&dt&&k>.06){
 const heading=atan2(e.pos.x-prevX,e.pos.z-prevZ)
 turn=heading+a
 }
 e.roll=roll;e.nose=pitch;e.turn=turn;e.stage=stage;e.ready=ready
 if(e.rush&&e.dive>=1){run.hurt(e);run.foes.splice(run.foes.indexOf(e),1);run.escaped++;return}
 if(ready&&!e.rush){
 e.attack-=dt
 if(e.attack<=0){e.firing=.24;run.hurt(e);e.attack=jet?1.85:e.attackIntervalS}
 }
}
