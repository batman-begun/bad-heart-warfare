import {approach,moveUnit} from './maneuvers.js'
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v)),tau=2*Math.PI
export const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a))
export class Run{
 constructor(data,difficulty,emit=()=>{}){
 this.data=data;this.emit=emit;this.difficulty=difficulty;this.seed=data.arena.seed;this.tick=0
 this.uid=0;this.score=this.hits=this.kills=this.shots=this.escaped=this.combo=this.bestCombo=0
 this.hp=data.arena.playerHp;this.wi=this.si=0;this.next()
 }
 rnd(){return (this.seed=Math.imul(1664525,this.seed)+1013904223>>>0)/4294967296}
 next(){
 this.checkpoint=Object.fromEntries(['seed','uid','score','kills','hits','shots','escaped','bestCombo','hp','wi','si','wave'].map(k=>[k,this[k]]))
 this.wave=(this.wave||0)+1;this.desc=this.data.waves[this.wave-1]
 this.yaw=0;this.pitch=-.078;this.hp=Math.min(1000,this.hp+70);this.foes=[];this.clock=this.switchTime=this.spCD=this.shield=this.emp=0
 this.loadout=this.data.weapons.map(w=>({...w,ammo:w.magazine,heat:0,over:false,reload:0,wait:0}))
 this.cancel();this.phase='fight'
 this.queue=this.desc.groups.flatMap(g=>Array.from({length:g.count},(_,j)=>({id:g.enemyId,at:(g.startS+g.intervalS*j)*(this.difficulty===0?1.24:this.difficulty===2?.9:1.08)}))).sort((a,b)=>a.at-b.at)
 this.total=this.queue.length
 this.spawnReady()
 }
 retry(){if(this.phase!=='lost')return;Object.assign(this,this.checkpoint);this.combo=0;this.next();this.hp=Math.max(this.hp,650)}
 cancel(){this.warm=0;this.lock=null}
 get gun(){return this.loadout[this.wi]}
 get support(){return this.data.supports[this.si]}
 get left(){return this.queue.length+this.foes.length}
 select(i){if(i===this.wi||!this.loadout[i]||this.loadout[i].unlockWave>this.wave)return
 this.wi=i;this.cancel();this.switchTime=.33;this.emit('switch')}
 spawnReady(){
 while(this.queue.length&&this.queue[0].at<=this.clock&&this.foes.length<24){
 let id=this.queue[0].id,unit=this.data.enemies.find(e=>e.id===id)
 let air=unit.domain==='air',sea=unit.domain==='sea',rush=unit.behavior==='rush'
 if(air&&this.foes.filter(e=>e.air).length>=10)break
 this.queue.shift()
 let uid=++this.uid,spread=[0,.48,.77,.87,1.1,1.22,1.45,1.72,2.1,2.6,Math.PI][this.wave],base=(this.rnd()*2-1)*spread
 let size=sea?2.25:id.startsWith('inf')?1.32:id.startsWith('armor')?1.42:air?1.22:1.52
 let center=air?0:sea?2.6:id.startsWith('ugv')?1.1:1.75
 const r=Math.max(1.2,unit.hitRadius*size,air?(id.startsWith('heli')?4.1:id.startsWith('jet')?4.6:1.9):0)
 let e={...unit,uid,air,sea,base,angle:base,size,r,center,pos:{x:0,y:0,z:0},rush,stunned:false,hit:0,maxHp:unit.hp}
 approach(e,this);this.foes.push(e)
 }}
 move(x,y){this.yaw=wrap(this.yaw+x);this.pitch=clamp(this.pitch+y,-.61,.98)}
 target(w,h,assist=true){
 let best=Infinity,pick=null
 for(let e of this.foes){
 if(!e.identified||!e.visible||!this.gun.validDomains.includes(e.domain)||e.dist>this.gun.range)continue
 let d=Math.hypot(e.x-w/2,e.y-h/2)/(e.radius+(assist?Math.min(15,h*.022):0))
 if(d<1&&d<best){best=d;pick=e}
 }return pick
 }
 hurt(e){
 this.hp=Math.max(0,this.hp-Math.round(e.damage*[.52,1,1.64][this.difficulty]*(this.shield>0?.35:1)))
 this.combo=0;this.emit('hurt',e)
 }
 hit(e,v){
 if(!this.foes.includes(e))return
 e.hp=Math.max(0,e.hp-v);e.hit=.085;if(!e.inbound&&!e.slow){e.reaction=1.2;e.slow=2.8}
 if(e.hp===0){this.foes.splice(this.foes.indexOf(e),1);this.kills++;this.combo++;this.bestCombo=Math.max(this.combo,this.bestCombo);this.score+=e.score+Math.min(100,(this.combo-1)*10);this.emit('explosion',e)}
 else this.emit('hit',e)
 }
 activate(){
 if(this.phase!=='fight'||this.spCD>0)return
 const s=this.support
 if(s.id==='repair'){if(this.hp>=1000)return false;this.hp=Math.min(1000,this.hp+s.magnitude)}
 if(s.id==='emp')this.emp=s.durationS
 if(s.id==='ciws')this.shield=s.durationS
 if(s.id==='artillery')for(let e of [...this.foes])if(e.visible&&e.identified&&e.dist<=155)this.hit(e,s.magnitude)
 this.spCD=s.cooldownS;this.emit('special');return true
 }
 fire(dt,pick,held,auto){
 let w=this.gun
 if(!held||this.switchTime>0||w.over||w.reload>0||w.wait>0||(auto&&!pick)||(w.lockS&&!pick)){this.cancel();return}
 if(w.lockS&&pick!==this.lock){this.warm=0;this.lock=pick;this.emit('lock')}
 this.warm+=dt
 if(this.warm<(w.lockS||w.chargeS||0))return
 this.cancel();this.shots++;w.ammo--;w.wait=1/w.shotsPerS;w.heat=Math.min(100,w.heat+w.heatPerShot);if(w.heat>=100)w.over=true
 this.emit('shot',pick)
 if(pick){this.hits++;this.hit(pick,w.damage)}
 if(w.ammo===0){w.reload=w.reloadS;this.emit('reload')}
 }
 step(dt,project,held,auto){
 if(this.phase!=='fight')return
 this.tick++;this.clock+=dt
 for(const key of ['switchTime','spCD','shield','emp'])this[key]=Math.max(0,this[key]-dt)
 this.spawnReady()
 for(let w of this.loadout){
 w.wait=Math.max(0,w.wait-dt)
 if(w.reload>0){w.reload=Math.max(0,w.reload-dt);if(!w.reload)w.ammo=w.magazine}
 if(w.over||w!==this.gun||w.wait===0||!held||w.reload>0)w.heat=Math.max(0,w.heat-w.coolPerS*dt)
 if(w.heat<=35)w.over=false
 }
 for(let e of [...this.foes]){
 e.hit=Math.max(0,e.hit-dt);e.stunned=this.emp>0&&e.robotic
 if(e.stunned)continue
 moveUnit(e,dt*[.88,1,1.17][this.difficulty],this)
 }
 if(!this.hp){this.phase='lost';return}
 const pick=project(this);this.fire(dt,pick,held,auto)
 if(this.clock>=this.desc.maxDurationS){
 for(let e of this.foes)this.hurt(e)
 this.escaped+=this.left;this.queue=[];this.foes=[]
 }
 if(!this.hp)this.phase='lost'
 else if(!this.left)this.phase=this.wave===10?'won':'break'
 }
}
