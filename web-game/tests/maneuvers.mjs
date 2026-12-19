import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Run} from '../dist/sim.js'
import {shore} from '../dist/maneuvers.js'
const data=JSON.parse(readFileSync('dist/mvp.json'))
const seen=new Set(),stages=new Set()
for(let i=0;i<10;i++){
 const r=new Run(data,1)
 while(r.wave<i+1)r.next()
 let previous=new Map()
 for(let frame=0;frame<60*64;frame++){
 r.hp=1000
 r.step(1/60,()=>null,false,true)
 for(const e of r.foes){
 const last=previous.get(e.uid)
 if(!last){
 assert(e.dist>255&&!e.identified&&e.scale<.05,e.id)
 seen.add(e.id)
 }
 else{
 if(e.inbound)assert(e.dist<=last.dist+.001&&e.scale>=last.scale,e.id)
 let delta=Math.hypot(e.pos.x-last.x,e.pos.y-last.y,e.pos.z-last.z)
 assert(delta<6,e.id+' '+e.age+' jump '+delta)
 }
 assert(Number.isFinite(e.nose+e.roll+e.turn+e.angle+e.dist+e.pos.y))
 if(e.sea)assert(e.dist>shore(e.angle))
 if(!e.air&&!e.sea&&e.parachute===0)assert(e.dist<shore(e.angle))
 stages.add(e.stage)
 previous.set(e.uid,{...e.pos,dist:e.dist,scale:e.scale})
 }
 }
}
assert.equal(seen.size,24)
for(let key of ['hover','strafe','flyby','bank','dive','orbit','survey','advance','hold','crouch','landing','patrol'])assert(stages.has(key),key)
console.log('Continuous movement verified',seen.size,[...stages])
const r=new Run(data,1)
for(let n=0;n<420;n++)r.step(1/60,()=>null,false,true)
const heli=r.foes.find(e=>e.id==='heli-attack')
r.hit(heli,104)
r.step(1/60,()=>null,false,true)
assert(heli.reaction>0&&heli.stage==='breakaway')
console.log('Damage response OK')
