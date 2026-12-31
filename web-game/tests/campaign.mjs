import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {Run} from '../dist/sim.js'
import {model} from '../dist/models.js'
const data=JSON.parse(readFileSync('dist/mvp.json'))
const names=new Set(data.waves.flatMap(w=>w.groups.map(g=>g.enemyId)))
assert.equal(names.size,24)
for(let id of names){
 const obj=model(id);obj.userData.animate(1)
 assert.ok(obj.children[0].geometry.attributes.position.count>36)
 assert.ok(data.enemies.find(e=>e.id===id))
}
const files=readFileSync('dist/sw.js','utf8').match(/assets='([^']+)'/)[1].split(' ')
for(const f of files)assert(existsSync('dist/'+f),f)
const dt=1/60
for(let difficulty=0;difficulty<3;difficulty++){
 const r=new Run(data,difficulty)
 assert.deepEqual(r.foes.map(e=>e.id),['armor-mbt','heli-attack','drone-delta'])
 const seen=new Set()
 do{
 if(r.phase==='break')r.next()
 if(r.wave>=5)r.select(4)
 else if(r.wave>=2)r.select(1)
 while(r.phase==='fight'){
 r.step(dt,s=>{for(let e of s.foes){seen.add(e.id);e.visible=true;e.x=e.y=320;e.radius=20}
 return s.target(640,640)},true,true)
 if(r.hp<850)r.activate()
 assert.ok(r.foes.length<=24&&r.foes.filter(e=>e.air).length<=10)
 assert.ok(r.clock<112&&Number.isFinite(r.hp)&&r.gun.ammo>=0)
 }
 }while(r.phase==='break')
 console.log('ideal aim',difficulty,r.phase,r.wave,r.hp,r.kills,r.escaped,seen.size)
 assert.equal(r.phase,'won');assert.equal(seen.size,24);assert.equal(r.kills+r.escaped,251)
}
const idle=new Run(data,1)
idle.select(5);assert.equal(idle.wi,0)
while(idle.phase==='fight')idle.step(dt,()=>null,false,true)
assert.equal(idle.phase,'lost')
idle.retry();assert.equal(idle.wave,1);assert.equal(idle.hp,1000);assert.equal(idle.foes.length,3)
for(let i=0;i<6;i++){
 const r=new Run(data,1)
 while(r.wave<6)r.next()
 r.select(i);r.switchTime=0
 const e=r.foes[0];assert.ok(e)
 for(let j=0;j<80&&!r.shots;j++)r.fire(dt,e,true,true)
 assert.equal(r.shots,1);assert.equal(r.gun.ammo,r.gun.magazine-1)
}
for(let i=0;i<4;i++){
 const r=new Run(data,1)
 while(r.wave<6)r.next()
 r.si=i;r.hp=730;const e=r.foes[0];e.visible=true;e.dist=55;e.identified=true
 assert.equal(r.activate(),true);assert.ok(r.spCD>0)
 assert.ok([r.hp===830,r.emp===4,r.shield===6,e.hp<e.maxHp][i])
}
console.log('loss, retry, support, weapons and offline files OK')
