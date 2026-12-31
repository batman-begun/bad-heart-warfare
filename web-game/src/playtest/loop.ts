export type TargetKind = 'orb' | 'swift' | 'heavy';
export type Phase = 'playing' | 'won' | 'lost';
export type Difficulty = 'relaxed' | 'standard' | 'storm';
const profiles = {
  relaxed: { gap: 1.13, life: 1.24, speed: .77, radius: 1.1, damage: 1, repair: 13 },
  standard: { gap: 1, life: 1, speed: 1, radius: 1, damage: 1, repair: 8 },
  storm: { gap: .72, life: .82, speed: 1.34, radius: .94, damage: 2, repair: 4 },
};

export interface Target {
  id: number;
  kind: TargetKind;
  x: number;
  y: number;
  /** Hit radius as a fraction of the arena. */
  r: number;
  life: number;
  maxLife: number;
  hp: number;
  maxHp: number;
  /** Normalized arena units per second. */
  vx: number;
  vy: number;
}

export interface Run {
  targets: Target[];
  difficulty: Difficulty;
  wave: number;
  score: number;
  health: number;
  phase: Phase;
  elapsed: number;
  intermission: number;
  hits: number;
  shots: number;
  combo: number;
  bestCombo: number;
  remaining: number;
  waveTotal: number;
  spawnIn: number;
  spawned: number;
  rng: number;
  nextId: number;
}

const waves: ReadonlyArray<{ pattern: readonly TargetKind[]; gap: number; expireDamage: number }> = [
  { pattern: ['orb', 'orb', 'orb', 'orb', 'swift', 'orb', 'orb', 'swift'], gap: 2.55, expireDamage: 4 },
  { pattern: ['orb', 'swift', 'orb', 'heavy', 'swift', 'orb', 'swift', 'orb', 'heavy', 'swift', 'orb', 'swift'], gap: 2.0, expireDamage: 5 },
  { pattern: ['heavy', 'orb', 'swift', 'heavy', 'swift', 'orb', 'swift', 'heavy', 'orb', 'swift', 'heavy', 'swift', 'orb', 'heavy', 'swift'], gap: 1.6, expireDamage: 6 },
];

const targetStats = {
  orb: { radius: 0.069, life: 5.5, speed: 0.036, hp: 1, points: 100 },
  swift: { radius: 0.054, life: 4.6, speed: 0.11, hp: 1, points: 160 },
  heavy: { radius: 0.083, life: 6.5, speed: 0.044, hp: 2, points: 220 },
};

function random(run: Run): number {
  run.rng = (Math.imul(run.rng, 1664525) + 1013904223) >>> 0;
  return run.rng / 4294967296;
}

export function createRun(seed = 0x424857, difficulty: Difficulty = 'standard'): Run {
  const waveTotal = waves[0]!.pattern.length;
  return {
    targets: [], difficulty, wave: 1, score: 0, health: 100, phase: 'playing',
    elapsed: 0, intermission: 0, hits: 0, shots: 0, combo: 0, bestCombo: 0,
    remaining: waveTotal, waveTotal, spawnIn: 0.65, spawned: 0,
    rng: seed >>> 0, nextId: 1,
  };
}

function spawn(run: Run, kind: TargetKind): void {
  const stats = targetStats[kind];
  const profile = profiles[run.difficulty];
  const radius = stats.radius * profile.radius;
  let x = 0.5;
  let y = 0.5;
  // Avoid spawning directly on an existing orb; finitely bounded if the board is full.
  for (let attempt = 0; attempt < 12; attempt++) {
    x = 0.16 + random(run) * 0.68;
    y = 0.17 + random(run) * 0.66;
    if (run.targets.every(other => Math.hypot(other.x - x, other.y - y) > radius + other.r + 0.035)) break;
  }
  const angle = random(run) * Math.PI * 2;
  const speed = stats.speed * profile.speed * (0.8 + random(run) * 0.4);
  const maxLife = stats.life * profile.life;
  run.targets.push({
    id: run.nextId++, kind, x, y, r: radius, life: maxLife, maxLife,
    vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
    hp: stats.hp, maxHp: stats.hp,
  });
}

function settle(run: Run): void {
  run.remaining = run.waveTotal - run.spawned + run.targets.length;
  if (run.phase !== 'playing' || run.remaining !== 0 || run.intermission > 0) return;
  if (run.wave === waves.length) {
    run.phase = 'won';
  } else {
    run.intermission = 2;
  }
}

/** Call only while playing. Ignore invalid time and cap long frame stalls. */
export function stepRun(run: Run, dt: number): void {
  if (run.phase !== 'playing' || !Number.isFinite(dt) || dt <= 0) return;
  dt = Math.min(dt, 0.1);
  run.elapsed += dt;

  if (run.intermission > 0) {
    run.intermission = Math.max(0, run.intermission - dt);
    if (run.intermission > 0) return;
    run.wave++;
    run.waveTotal = waves[run.wave - 1]!.pattern.length;
    run.remaining = run.waveTotal;
    run.spawned = 0;
    run.spawnIn = 0.55;
    run.health = Math.min(100, run.health + profiles[run.difficulty].repair);
    return;
  }

  const spec = waves[run.wave - 1]!;
  for (let i = run.targets.length - 1; i >= 0; i--) {
    const target = run.targets[i]!;
    target.life = Math.max(0, target.life - dt);
    if (target.life === 0) {
      run.targets.splice(i, 1);
      run.health = Math.max(0, run.health - spec.expireDamage * profiles[run.difficulty].damage);
      run.combo = 0;
      continue;
    }
    target.x += target.vx * dt;
    target.y += target.vy * dt;
    // A small margin keeps the whole target inside the playfield.
    const lo = target.r + 0.025;
    const hi = 1 - lo;
    if (target.x < lo || target.x > hi) {
      target.x = Math.max(lo, Math.min(hi, target.x));
      target.vx *= -1;
    }
    if (target.y < lo || target.y > hi) {
      target.y = Math.max(lo, Math.min(hi, target.y));
      target.vy *= -1;
    }
  }

  if (run.health === 0) {
    run.phase = 'lost';
    settle(run);
    return;
  }

  if (run.spawned < run.waveTotal) {
    run.spawnIn -= dt;
    if (run.spawnIn <= 0) {
      spawn(run, spec.pattern[run.spawned++]!);
      run.spawnIn += spec.gap * profiles[run.difficulty].gap;
    }
  }

  settle(run);
}

/**
 * Activate at most one orb. Pass viewport width and height divided by the
 * shorter dimension to match circles drawn using the shorter dimension.
 */
export function pulse(run: Run, x: number, y: number, axisX = 1, axisY = 1): boolean {
  if (run.phase !== 'playing' || run.intermission > 0
    || !Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > 1 || y < 0 || y > 1
    || !Number.isFinite(axisX) || !Number.isFinite(axisY) || axisX <= 0 || axisY <= 0) return false;
  axisX = Math.max(1, Math.min(10, axisX));
  axisY = Math.max(1, Math.min(10, axisY));
  run.shots++;

  let index = -1;
  let bestDistance = Infinity;
  for (let i = 0; i < run.targets.length; i++) {
    const target = run.targets[i]!;
    const distance = Math.hypot((target.x - x) * axisX, (target.y - y) * axisY);
    // Prefer direct hits over nearby assist hits when orbs overlap.
    if (distance <= target.r + 0.018) {
      const rank = distance / target.r;
      if (rank < bestDistance) {
        bestDistance = rank;
        index = i;
      }
    }
  }

  if (index === -1) {
    run.combo = 0;
    return false;
  }

  run.hits++;
  const target = run.targets[index]!;
  target.hp--;
  if (target.hp < 1) {
    run.targets.splice(index, 1);
    run.combo++;
    run.bestCombo = Math.max(run.bestCombo, run.combo);
    run.score += targetStats[target.kind].points + Math.min(10, run.combo - 1) * 10;
    settle(run);
  }
  return true;
}
