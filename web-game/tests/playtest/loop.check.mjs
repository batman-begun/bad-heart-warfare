import assert from 'node:assert/strict';
import { createRun, stepRun, pulse } from '../../src/playtest/loop.ts';
const advance = (run, seconds) => {
  for (let i = 0; i < Math.ceil(seconds * 20); i++) stepRun(run, 0.05);
};
const first = createRun();
advance(first, 0.7);
assert.equal(first.targets.length, 1);
const target = first.targets[0];
assert.equal(pulse(first, target.x + target.r + 0.012, target.y), true);
assert.equal(first.targets.length, 0);
assert.equal(first.score, 100);
assert.equal(first.hits, 1);
assert.equal(first.remaining, 7);
assert.equal(pulse(first, 0.5, 0.5), false);
assert.equal(first.combo, 0);
const saved = structuredClone(first);
stepRun(first, NaN); stepRun(first, -0.05); stepRun(first, 0);
assert.deepEqual(first, saved);
assert.equal(pulse(first, Infinity, 0.5), false);
assert.deepEqual(first, saved);
stepRun(first, 3600);
assert.ok(first.elapsed < saved.elapsed + 0.1001);
assert.equal(first.health, saved.health);
const wide = createRun();
advance(wide, 0.7);
const wideTarget = wide.targets[0];
assert.equal(pulse(wide, wideTarget.x + wideTarget.r * 0.8, wideTarget.y, 2.15, 1), false);
assert.equal(pulse(wide, wideTarget.x + wideTarget.r * 0.5, wideTarget.y, 2.15, 1), true);
assert.equal(pulse(wide, 0.5, 0.5, Infinity, 1), false);
assert.equal(wide.shots, 2);
const determinism1 = createRun(40), determinism2 = createRun(40);
advance(determinism1, 4); advance(determinism2, 4);
assert.deepEqual(determinism1, determinism2);
advance(determinism2, 2);
assert.notDeepEqual(determinism1, determinism2);
const lose = createRun();
advance(lose, 120);
assert.equal(lose.phase, 'lost');
assert.equal(lose.health, 0);
const beforeLostPulse = structuredClone(lose);
assert.equal(pulse(lose, 0.5, 0.5), false);
assert.deepEqual(lose, beforeLostPulse);
const win = createRun();
let sawHeavy = false, sawIntermission = false;
for (let i = 0; i < 2200 && win.phase === 'playing'; i++) {
  stepRun(win, 0.05);
  if (win.intermission > 0) {
    sawIntermission = true;
    const shots = win.shots;
    assert.equal(pulse(win, 0.5, 0.5), false);
    assert.equal(win.shots, shots);
  }
  for (const item of [...win.targets]) {
    const previous = win.score;
    assert.equal(pulse(win, item.x, item.y), true);
    if (item.kind === 'heavy') {
      sawHeavy = true;
      assert.equal(item.hp, 1);
      assert.equal(win.score, previous);
      assert.equal(pulse(win, item.x, item.y), true);
    }
  }
}
assert.ok(sawHeavy && sawIntermission);
assert.equal(win.phase, 'won');
assert.equal(win.wave, 3);
assert.equal(win.health, 100);
assert.equal(win.remaining, 0);
assert.equal(win.hits, win.shots);
assert.equal(win.bestCombo, 35);
assert.ok(win.elapsed < 90);
console.log('PASS: hit assist, miss and combo, invalid input, frame-stall cap, deterministic seeds, loss, clear with all wave/intermission/heavy checks');
console.log(JSON.stringify({winTime:win.elapsed,lossTime:lose.elapsed,perfectScore:win.score,totalHits:win.hits}));
for (const level of ['relaxed','storm']) {
 const variant = createRun(12,level);
 advance(variant,.75);
 assert.equal(variant.difficulty,level);
 assert.ok(variant.targets[0]);
 assert.ok(level === 'storm' ? variant.targets[0].maxLife < 5.5 : variant.targets[0].maxLife > 5.5);
 for(let i=0;i<3200 && variant.phase==='playing';i++){
  stepRun(variant,.05);
  for(const item of [...variant.targets]){
    assert.ok(pulse(variant,item.x,item.y));
    if (item.hp) assert.ok(pulse(variant,item.x,item.y));
  }
 }
 assert.equal(variant.phase,'won');
}
console.log('PASS: both additional difficulties finish all waves');
