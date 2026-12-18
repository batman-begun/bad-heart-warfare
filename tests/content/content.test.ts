import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseGameContent } from '../../src/content/loader';
import type { ContentValidationError, GameContent } from '../../src/content/loader';

interface TestSpawnExtents {
  ground: unknown;
  air: unknown;
  sea: unknown;
  [key: string]: unknown;
}

interface TestArena {
  id: unknown;
  radius: unknown;
  spawnExtents: TestSpawnExtents;
  defenseBoundary: unknown;
  playerHp: unknown;
  betweenWaveRepair: unknown;
  maxActiveEnemies: unknown;
  maxAir: unknown;
  maxQueued: unknown;
  rearmAmmo: unknown;
  seed: unknown;
  [key: string]: unknown;
}

interface TestDefaults {
  language: unknown;
  controlMode: unknown;
  fireMode: unknown;
  touchSensitivity: unknown;
  motionSensitivity: unknown;
  hybridSensitivity: unknown;
  masterVolume: unknown;
  sfxVolume: unknown;
  ambienceVolume: unknown;
  musicVolume: unknown;
  vibration: unknown;
  reducedMotion: unknown;
  selectedSupport: unknown;
  quality: unknown;
  [key: string]: unknown;
}

interface TestEnemy {
  id: unknown;
  name: unknown;
  domain: unknown;
  behavior: unknown;
  hp: unknown;
  speed: unknown;
  damage: unknown;
  attackIntervalS: unknown;
  hitRadius: unknown;
  score: unknown;
  audioFamily: unknown;
  robotic: unknown;
  visualRef: unknown;
  unlockWave?: unknown;
  [key: string]: unknown;
}

interface TestWeapon {
  id: unknown;
  name: unknown;
  mode: unknown;
  damage: unknown;
  shotsPerS: unknown;
  magazine: unknown;
  reloadS: unknown;
  heatPerShot: unknown;
  coolPerS: unknown;
  range: unknown;
  projectile: unknown;
  validDomains: unknown;
  audioFamily: unknown;
  unlockWave: unknown;
  lockS?: unknown;
  chargeS?: unknown;
  [key: string]: unknown;
}

interface TestSupport {
  id: unknown;
  name: unknown;
  cooldownS: unknown;
  effect: unknown;
  magnitude: unknown;
  durationS: unknown;
  unlockWave: unknown;
  [key: string]: unknown;
}

interface TestGroup {
  startS: unknown;
  enemyId: unknown;
  count: unknown;
  intervalS: unknown;
  [key: string]: unknown;
}

interface TestWave {
  wave: unknown;
  name: unknown;
  groups: TestGroup[];
  weather: unknown;
  maxDurationS: unknown;
  intermissionS: unknown;
  [key: string]: unknown;
}

interface TestContent {
  schemaVersion: unknown;
  gameVersion: unknown;
  status: unknown;
  arena: TestArena;
  defaults: TestDefaults;
  weapons: TestWeapon[];
  supports: TestSupport[];
  enemies: TestEnemy[];
  waves: TestWave[];
  [key: string]: unknown;
}

interface InvalidCase {
  name: string;
  path: string;
  mutate: (content: TestContent) => void;
}

const CONTENT_PATH = 'content/mvp.json';

function baseline(): TestContent {
  const raw: unknown = JSON.parse(readFileSync(CONTENT_PATH, 'utf8'));
  return structuredClone(raw) as TestContent;
}

function expectValid(value: unknown): GameContent {
  const result = parseGameContent(value);
  expect(result.ok).toBe(true);
  if (!result.ok) {
    throw new Error(
      `expected valid content, got: ${result.errors
        .map((error) => `${error.path}: ${error.message}`)
        .join('; ')}`,
    );
  }
  return result.value;
}

function expectInvalid(value: unknown, pathPart?: string): ContentValidationError[] {
  const result = parseGameContent(value);
  expect(result.ok).toBe(false);
  if (result.ok) {
    throw new Error('expected invalid content');
  }
  expect(result.errors.length).toBeGreaterThan(0);
  if (pathPart !== undefined) {
    expect(result.errors.some((error) => error.path.includes(pathPart))).toBe(true);
  }
  return result.errors;
}

function setRaw(target: Record<string, unknown>, key: string, value: unknown): void {
  target[key] = value;
}

function enemy(content: TestContent, index: number): TestEnemy {
  const item = content.enemies[index];
  if (item === undefined) {
    throw new Error(`missing enemy fixture at ${index}`);
  }
  return item;
}

function enemyById(content: TestContent, id: string): TestEnemy {
  const item = content.enemies.find((candidate) => candidate.id === id);
  if (item === undefined) {
    throw new Error(`missing enemy fixture "${id}"`);
  }
  return item;
}

function weapon(content: TestContent, index: number): TestWeapon {
  const item = content.weapons[index];
  if (item === undefined) {
    throw new Error(`missing weapon fixture at ${index}`);
  }
  return item;
}

function weaponById(content: TestContent, id: string): TestWeapon {
  const item = content.weapons.find((candidate) => candidate.id === id);
  if (item === undefined) {
    throw new Error(`missing weapon fixture "${id}"`);
  }
  return item;
}

function support(content: TestContent, index: number): TestSupport {
  const item = content.supports[index];
  if (item === undefined) {
    throw new Error(`missing support fixture at ${index}`);
  }
  return item;
}

function supportById(content: TestContent, id: string): TestSupport {
  const item = content.supports.find((candidate) => candidate.id === id);
  if (item === undefined) {
    throw new Error(`missing support fixture "${id}"`);
  }
  return item;
}

function wave(content: TestContent, index: number): TestWave {
  const item = content.waves[index];
  if (item === undefined) {
    throw new Error(`missing wave fixture at ${index}`);
  }
  return item;
}

function group(content: TestContent, waveIndex: number, groupIndex: number): TestGroup {
  const item = wave(content, waveIndex).groups[groupIndex];
  if (item === undefined) {
    throw new Error(`missing group fixture at waves[${waveIndex}].groups[${groupIndex}]`);
  }
  return item;
}

const arenaCases: InvalidCase[] = [
  {
    name: 'non-object arena',
    path: 'arena',
    mutate: (content) => setRaw(content, 'arena', 'arena'),
  },
  {
    name: 'empty arena id',
    path: 'arena.id',
    mutate: (content) => {
      content.arena.id = '';
    },
  },
  {
    name: 'zero arena radius',
    path: 'arena.radius',
    mutate: (content) => {
      content.arena.radius = 0;
    },
  },
  {
    name: 'negative arena radius',
    path: 'arena.radius',
    mutate: (content) => {
      content.arena.radius = -1;
    },
  },
  {
    name: 'NaN arena radius',
    path: 'arena.radius',
    mutate: (content) => {
      content.arena.radius = Number.NaN;
    },
  },
  {
    name: 'infinite arena radius',
    path: 'arena.radius',
    mutate: (content) => {
      content.arena.radius = Number.POSITIVE_INFINITY;
    },
  },
  {
    name: 'defense boundary at arena radius',
    path: 'arena.defenseBoundary',
    mutate: (content) => {
      content.arena.defenseBoundary = 200;
    },
  },
  {
    name: 'zero player HP',
    path: 'arena.playerHp',
    mutate: (content) => {
      content.arena.playerHp = 0;
    },
  },
  {
    name: 'negative between-wave repair',
    path: 'arena.betweenWaveRepair',
    mutate: (content) => {
      content.arena.betweenWaveRepair = -1;
    },
  },
  {
    name: 'zero active cap',
    path: 'arena.maxActiveEnemies',
    mutate: (content) => {
      content.arena.maxActiveEnemies = 0;
    },
  },
  {
    name: 'fractional active cap',
    path: 'arena.maxActiveEnemies',
    mutate: (content) => {
      content.arena.maxActiveEnemies = 2.5;
    },
  },
  {
    name: 'air cap above active cap',
    path: 'arena.maxAir',
    mutate: (content) => {
      content.arena.maxAir = 25;
    },
  },
  {
    name: 'negative queue cap',
    path: 'arena.maxQueued',
    mutate: (content) => {
      content.arena.maxQueued = -1;
    },
  },
  {
    name: 'non-boolean rearm flag',
    path: 'arena.rearmAmmo',
    mutate: (content) => {
      content.arena.rearmAmmo = 'yes';
    },
  },
  {
    name: 'fractional seed',
    path: 'arena.seed',
    mutate: (content) => {
      content.arena.seed = 1.5;
    },
  },
  {
    name: 'unknown arena field',
    path: 'arena.gravity',
    mutate: (content) => setRaw(content.arena, 'gravity', 9.8),
  },
];

const spawnExtentCases: InvalidCase[] = [
  {
    name: 'missing ground extent',
    path: 'arena.spawnExtents.ground',
    mutate: (content) => {
      Reflect.deleteProperty(content.arena.spawnExtents, 'ground');
    },
  },
  {
    name: 'one-element extent',
    path: 'arena.spawnExtents.ground',
    mutate: (content) => {
      content.arena.spawnExtents.ground = [100];
    },
  },
  {
    name: 'three-element extent',
    path: 'arena.spawnExtents.ground',
    mutate: (content) => {
      content.arena.spawnExtents.ground = [100, 140, 200];
    },
  },
  {
    name: 'reversed extent',
    path: 'arena.spawnExtents.ground',
    mutate: (content) => {
      content.arena.spawnExtents.ground = [140, 100];
    },
  },
  {
    name: 'zero minimum extent',
    path: 'arena.spawnExtents.ground',
    mutate: (content) => {
      content.arena.spawnExtents.ground = [0, 140];
    },
  },
  {
    name: 'extent beyond arena radius',
    path: 'arena.spawnExtents.ground',
    mutate: (content) => {
      content.arena.spawnExtents.ground = [100, 250];
    },
  },
  {
    name: 'NaN extent',
    path: 'arena.spawnExtents.ground',
    mutate: (content) => {
      content.arena.spawnExtents.ground = [Number.NaN, 140];
    },
  },
  {
    name: 'extent inside defense boundary',
    path: 'arena.spawnExtents.ground',
    mutate: (content) => {
      content.arena.spawnExtents.ground = [10, 140];
    },
  },
  {
    name: 'unknown spawn domain',
    path: 'arena.spawnExtents.orbit',
    mutate: (content) => {
      content.arena.spawnExtents.orbit = [100, 140];
    },
  },
];

const defaultsCases: InvalidCase[] = [
  {
    name: 'invalid language',
    path: 'defaults.language',
    mutate: (content) => {
      content.defaults.language = 'fr';
    },
  },
  {
    name: 'invalid control mode',
    path: 'defaults.controlMode',
    mutate: (content) => {
      content.defaults.controlMode = 'tilt';
    },
  },
  {
    name: 'invalid fire mode',
    path: 'defaults.fireMode',
    mutate: (content) => {
      content.defaults.fireMode = 'burst';
    },
  },
  {
    name: 'touch sensitivity below range',
    path: 'defaults.touchSensitivity',
    mutate: (content) => {
      content.defaults.touchSensitivity = 0.3;
    },
  },
  {
    name: 'touch sensitivity above range',
    path: 'defaults.touchSensitivity',
    mutate: (content) => {
      content.defaults.touchSensitivity = 2.6;
    },
  },
  {
    name: 'motion sensitivity above range',
    path: 'defaults.motionSensitivity',
    mutate: (content) => {
      content.defaults.motionSensitivity = 2.1;
    },
  },
  {
    name: 'hybrid sensitivity below range',
    path: 'defaults.hybridSensitivity',
    mutate: (content) => {
      content.defaults.hybridSensitivity = 0.2;
    },
  },
  {
    name: 'master volume above one',
    path: 'defaults.masterVolume',
    mutate: (content) => {
      content.defaults.masterVolume = 1.1;
    },
  },
  {
    name: 'negative sfx volume',
    path: 'defaults.sfxVolume',
    mutate: (content) => {
      content.defaults.sfxVolume = -0.1;
    },
  },
  {
    name: 'NaN ambience volume',
    path: 'defaults.ambienceVolume',
    mutate: (content) => {
      content.defaults.ambienceVolume = Number.NaN;
    },
  },
  {
    name: 'invalid vibration flag',
    path: 'defaults.vibration',
    mutate: (content) => {
      content.defaults.vibration = 'on';
    },
  },
  {
    name: 'invalid reduced motion flag',
    path: 'defaults.reducedMotion',
    mutate: (content) => {
      content.defaults.reducedMotion = 'no';
    },
  },
  {
    name: 'invalid quality tier',
    path: 'defaults.quality',
    mutate: (content) => {
      content.defaults.quality = 'ultra';
    },
  },
  {
    name: 'unknown default support',
    path: 'defaults.selectedSupport',
    mutate: (content) => {
      content.defaults.selectedSupport = 'missing';
    },
  },
  {
    name: 'missing control mode',
    path: 'defaults.controlMode',
    mutate: (content) => {
      Reflect.deleteProperty(content.defaults, 'controlMode');
    },
  },
  {
    name: 'unknown defaults field',
    path: 'defaults.invertY',
    mutate: (content) => setRaw(content.defaults, 'invertY', true),
  },
];

const enemyCases: InvalidCase[] = [
  {
    name: 'duplicate enemy id',
    path: 'enemies[1].id',
    mutate: (content) => {
      enemy(content, 1).id = enemy(content, 0).id;
    },
  },
  {
    name: 'unknown enemy domain',
    path: 'enemies[0].domain',
    mutate: (content) => {
      enemy(content, 0).domain = 'space';
    },
  },
  {
    name: 'unknown enemy behavior',
    path: 'enemies[0].behavior',
    mutate: (content) => {
      enemy(content, 0).behavior = 'teleport';
    },
  },
  {
    name: 'zero enemy hp',
    path: 'enemies[0].hp',
    mutate: (content) => {
      enemy(content, 0).hp = 0;
    },
  },
  {
    name: 'negative enemy hp',
    path: 'enemies[0].hp',
    mutate: (content) => {
      enemy(content, 0).hp = -5;
    },
  },
  {
    name: 'NaN enemy speed',
    path: 'enemies[0].speed',
    mutate: (content) => {
      enemy(content, 0).speed = Number.NaN;
    },
  },
  {
    name: 'negative enemy damage',
    path: 'enemies[0].damage',
    mutate: (content) => {
      enemy(content, 0).damage = -1;
    },
  },
  {
    name: 'zero enemy hit radius',
    path: 'enemies[0].hitRadius',
    mutate: (content) => {
      enemy(content, 0).hitRadius = 0;
    },
  },
  {
    name: 'zero enemy score',
    path: 'enemies[0].score',
    mutate: (content) => {
      enemy(content, 0).score = 0;
    },
  },
  {
    name: 'negative attack interval',
    path: 'enemies[0].attackIntervalS',
    mutate: (content) => {
      enemy(content, 0).attackIntervalS = -1;
    },
  },
  {
    name: 'walker with zero attack interval',
    path: 'enemies[0].attackIntervalS',
    mutate: (content) => {
      enemy(content, 0).attackIntervalS = 0;
    },
  },
  {
    name: 'rush with periodic attack interval',
    path: 'enemies[12].attackIntervalS',
    mutate: (content) => {
      enemyById(content, 'drone-fpv').attackIntervalS = 3;
    },
  },
  {
    name: 'string enemy hp',
    path: 'enemies[0].hp',
    mutate: (content) => {
      enemy(content, 0).hp = '22';
    },
  },
  {
    name: 'invalid optional enemy unlock wave',
    path: 'enemies[0].unlockWave',
    mutate: (content) => {
      enemy(content, 0).unlockWave = 0;
    },
  },
  {
    name: 'missing enemy hp',
    path: 'enemies[0].hp',
    mutate: (content) => {
      Reflect.deleteProperty(enemy(content, 0), 'hp');
    },
  },
  {
    name: 'unknown enemy field',
    path: 'enemies[0].armor',
    mutate: (content) => setRaw(enemy(content, 0), 'armor', 5),
  },
];

const weaponCases: InvalidCase[] = [
  {
    name: 'duplicate weapon id',
    path: 'weapons[1].id',
    mutate: (content) => {
      weapon(content, 1).id = weapon(content, 0).id;
    },
  },
  {
    name: 'unknown weapon mode',
    path: 'weapons[0].mode',
    mutate: (content) => {
      weapon(content, 0).mode = 'minigun';
    },
  },
  {
    name: 'unknown projectile',
    path: 'weapons[0].projectile',
    mutate: (content) => {
      weapon(content, 0).projectile = 'laser';
    },
  },
  {
    name: 'zero weapon damage',
    path: 'weapons[0].damage',
    mutate: (content) => {
      weapon(content, 0).damage = 0;
    },
  },
  {
    name: 'NaN shots per second',
    path: 'weapons[0].shotsPerS',
    mutate: (content) => {
      weapon(content, 0).shotsPerS = Number.NaN;
    },
  },
  {
    name: 'zero magazine',
    path: 'weapons[0].magazine',
    mutate: (content) => {
      weapon(content, 0).magazine = 0;
    },
  },
  {
    name: 'negative reload',
    path: 'weapons[0].reloadS',
    mutate: (content) => {
      weapon(content, 0).reloadS = -1;
    },
  },
  {
    name: 'negative heat per shot',
    path: 'weapons[0].heatPerShot',
    mutate: (content) => {
      weapon(content, 0).heatPerShot = -0.1;
    },
  },
  {
    name: 'zero cooling',
    path: 'weapons[0].coolPerS',
    mutate: (content) => {
      weapon(content, 0).coolPerS = 0;
    },
  },
  {
    name: 'zero weapon range',
    path: 'weapons[0].range',
    mutate: (content) => {
      weapon(content, 0).range = 0;
    },
  },
  {
    name: 'empty valid domains',
    path: 'weapons[0].validDomains',
    mutate: (content) => {
      weapon(content, 0).validDomains = [];
    },
  },
  {
    name: 'duplicate valid domain',
    path: 'weapons[0].validDomains[1]',
    mutate: (content) => {
      weapon(content, 0).validDomains = ['ground', 'ground'];
    },
  },
  {
    name: 'unknown valid domain',
    path: 'weapons[0].validDomains[0]',
    mutate: (content) => {
      weapon(content, 0).validDomains = ['space'];
    },
  },
  {
    name: 'zero weapon unlock',
    path: 'weapons[0].unlockWave',
    mutate: (content) => {
      weapon(content, 0).unlockWave = 0;
    },
  },
  {
    name: 'weapon unlock above ten',
    path: 'weapons[0].unlockWave',
    mutate: (content) => {
      weapon(content, 0).unlockWave = 11;
    },
  },
  {
    name: 'fractional weapon unlock',
    path: 'weapons[0].unlockWave',
    mutate: (content) => {
      weapon(content, 0).unlockWave = 2.5;
    },
  },
  {
    name: 'string weapon unlock',
    path: 'weapons[0].unlockWave',
    mutate: (content) => {
      weapon(content, 0).unlockWave = '2';
    },
  },
  {
    name: 'missing lock time',
    path: 'weapons[2].lockS',
    mutate: (content) => {
      Reflect.deleteProperty(weaponById(content, 'guided'), 'lockS');
    },
  },
  {
    name: 'zero lock time',
    path: 'weapons[2].lockS',
    mutate: (content) => {
      weaponById(content, 'guided').lockS = 0;
    },
  },
  {
    name: 'missing charge time',
    path: 'weapons[5].chargeS',
    mutate: (content) => {
      Reflect.deleteProperty(weaponById(content, 'railgun'), 'chargeS');
    },
  },
  {
    name: 'zero charge time',
    path: 'weapons[5].chargeS',
    mutate: (content) => {
      weaponById(content, 'railgun').chargeS = 0;
    },
  },
  {
    name: 'lock time on rapid weapon',
    path: 'weapons[0].lockS',
    mutate: (content) => {
      weapon(content, 0).lockS = 0.5;
    },
  },
  {
    name: 'charge time on beam weapon',
    path: 'weapons[4].chargeS',
    mutate: (content) => {
      weapon(content, 4).chargeS = 0.5;
    },
  },
  {
    name: 'unknown weapon field',
    path: 'weapons[0].tier',
    mutate: (content) => setRaw(weapon(content, 0), 'tier', 2),
  },
];

const supportCases: InvalidCase[] = [
  {
    name: 'duplicate support id',
    path: 'supports[1].id',
    mutate: (content) => {
      support(content, 1).id = support(content, 0).id;
    },
  },
  {
    name: 'unknown support effect',
    path: 'supports[0].effect',
    mutate: (content) => {
      support(content, 0).effect = 'nuke';
    },
  },
  {
    name: 'zero cooldown',
    path: 'supports[0].cooldownS',
    mutate: (content) => {
      support(content, 0).cooldownS = 0;
    },
  },
  {
    name: 'NaN cooldown',
    path: 'supports[0].cooldownS',
    mutate: (content) => {
      support(content, 0).cooldownS = Number.NaN;
    },
  },
  {
    name: 'negative magnitude',
    path: 'supports[0].magnitude',
    mutate: (content) => {
      support(content, 0).magnitude = -1;
    },
  },
  {
    name: 'zero repair magnitude',
    path: 'supports[0].magnitude',
    mutate: (content) => {
      support(content, 0).magnitude = 0;
    },
  },
  {
    name: 'damage reduction above one',
    path: 'supports[2].magnitude',
    mutate: (content) => {
      supportById(content, 'ciws').magnitude = 1.5;
    },
  },
  {
    name: 'zero stun duration',
    path: 'supports[1].durationS',
    mutate: (content) => {
      supportById(content, 'emp').durationS = 0;
    },
  },
  {
    name: 'negative duration',
    path: 'supports[0].durationS',
    mutate: (content) => {
      support(content, 0).durationS = -1;
    },
  },
  {
    name: 'zero support unlock',
    path: 'supports[0].unlockWave',
    mutate: (content) => {
      support(content, 0).unlockWave = 0;
    },
  },
  {
    name: 'support unlock above ten',
    path: 'supports[0].unlockWave',
    mutate: (content) => {
      support(content, 0).unlockWave = 11;
    },
  },
  {
    name: 'unknown support field',
    path: 'supports[0].color',
    mutate: (content) => setRaw(support(content, 0), 'color', 'red'),
  },
];

const waveCases: InvalidCase[] = [
  {
    name: 'duplicate wave number',
    path: 'waves[1].wave',
    mutate: (content) => {
      wave(content, 1).wave = wave(content, 0).wave;
    },
  },
  {
    name: 'missing wave number',
    path: 'waves',
    mutate: (content) => {
      wave(content, 0).wave = 2;
    },
  },
  {
    name: 'wave number above ten',
    path: 'waves[0].wave',
    mutate: (content) => {
      wave(content, 0).wave = 11;
    },
  },
  {
    name: 'fractional wave number',
    path: 'waves[0].wave',
    mutate: (content) => {
      wave(content, 0).wave = 1.5;
    },
  },
  {
    name: 'string wave number',
    path: 'waves[0].wave',
    mutate: (content) => {
      wave(content, 0).wave = '1';
    },
  },
  {
    name: 'missing enemy reference',
    path: 'waves[0].groups[0].enemyId',
    mutate: (content) => {
      group(content, 0, 0).enemyId = 'missing-enemy';
    },
  },
  {
    name: 'unknown weather',
    path: 'waves[0].weather',
    mutate: (content) => {
      wave(content, 0).weather = 'snow';
    },
  },
  {
    name: 'zero wave duration',
    path: 'waves[0].maxDurationS',
    mutate: (content) => {
      wave(content, 0).maxDurationS = 0;
    },
  },
  {
    name: 'negative intermission',
    path: 'waves[0].intermissionS',
    mutate: (content) => {
      wave(content, 0).intermissionS = -1;
    },
  },
  {
    name: 'group start at wave duration',
    path: 'waves[0].groups[0].startS',
    mutate: (content) => {
      group(content, 0, 0).startS = 90;
    },
  },
  {
    name: 'group last spawn beyond wave duration',
    path: 'waves[0].groups[0]',
    mutate: (content) => {
      const item = group(content, 0, 0);
      item.startS = 89;
      item.count = 2;
      item.intervalS = 2;
    },
  },
  {
    name: 'negative group start',
    path: 'waves[0].groups[0].startS',
    mutate: (content) => {
      group(content, 0, 0).startS = -1;
    },
  },
  {
    name: 'NaN group start',
    path: 'waves[0].groups[0].startS',
    mutate: (content) => {
      group(content, 0, 0).startS = Number.NaN;
    },
  },
  {
    name: 'zero group interval',
    path: 'waves[0].groups[0].intervalS',
    mutate: (content) => {
      group(content, 0, 0).intervalS = 0;
    },
  },
  {
    name: 'negative group interval',
    path: 'waves[0].groups[0].intervalS',
    mutate: (content) => {
      group(content, 0, 0).intervalS = -1;
    },
  },
  {
    name: 'zero group count',
    path: 'waves[0].groups[0].count',
    mutate: (content) => {
      group(content, 0, 0).count = 0;
    },
  },
  {
    name: 'negative group count',
    path: 'waves[0].groups[0].count',
    mutate: (content) => {
      group(content, 0, 0).count = -2;
    },
  },
  {
    name: 'fractional group count',
    path: 'waves[0].groups[0].count',
    mutate: (content) => {
      group(content, 0, 0).count = 1.5;
    },
  },
  {
    name: 'string group count',
    path: 'waves[0].groups[0].count',
    mutate: (content) => {
      group(content, 0, 0).count = '12';
    },
  },
  {
    name: 'empty group list',
    path: 'waves[0].groups',
    mutate: (content) => {
      wave(content, 0).groups = [];
    },
  },
  {
    name: 'unknown group field',
    path: 'waves[0].groups[0].lane',
    mutate: (content) => setRaw(group(content, 0, 0), 'lane', 'left'),
  },
  {
    name: 'unknown wave field',
    path: 'waves[0].boss',
    mutate: (content) => setRaw(wave(content, 0), 'boss', true),
  },
];

const rosterCases: InvalidCase[] = [
  {
    name: '23 enemies',
    path: 'enemies',
    mutate: (content) => {
      content.enemies.pop();
    },
  },
  {
    name: '25 enemies',
    path: 'enemies',
    mutate: (content) => {
      const extra = structuredClone(enemy(content, 0));
      extra.id = 'extra-enemy';
      content.enemies.push(extra);
    },
  },
  {
    name: '5 weapons',
    path: 'weapons',
    mutate: (content) => {
      content.weapons.pop();
    },
  },
  {
    name: '7 weapons',
    path: 'weapons',
    mutate: (content) => {
      const extra = structuredClone(weapon(content, 0));
      extra.id = 'extra-weapon';
      content.weapons.push(extra);
    },
  },
  {
    name: '3 supports',
    path: 'supports',
    mutate: (content) => {
      content.supports.pop();
    },
  },
  {
    name: '5 supports',
    path: 'supports',
    mutate: (content) => {
      const extra = structuredClone(support(content, 0));
      extra.id = 'extra-support';
      content.supports.push(extra);
    },
  },
  {
    name: '9 waves',
    path: 'waves',
    mutate: (content) => {
      content.waves.pop();
    },
  },
  {
    name: '11 waves',
    path: 'waves',
    mutate: (content) => {
      content.waves.push(structuredClone(wave(content, 9)));
    },
  },
];

const typeCases: InvalidCase[] = [
  {
    name: 'non-object defaults',
    path: 'defaults',
    mutate: (content) => setRaw(content, 'defaults', []),
  },
  {
    name: 'non-array weapons',
    path: 'weapons',
    mutate: (content) => setRaw(content, 'weapons', {}),
  },
  {
    name: 'non-array supports',
    path: 'supports',
    mutate: (content) => setRaw(content, 'supports', 'supports'),
  },
  {
    name: 'non-array enemies',
    path: 'enemies',
    mutate: (content) => setRaw(content, 'enemies', {}),
  },
  {
    name: 'non-array waves',
    path: 'waves',
    mutate: (content) => setRaw(content, 'waves', {}),
  },
  {
    name: 'non-array groups',
    path: 'waves[0].groups',
    mutate: (content) => setRaw(wave(content, 0), 'groups', {}),
  },
  {
    name: 'non-object enemy',
    path: 'enemies[0]',
    mutate: (content) => {
      content.enemies[0] = null as unknown as TestEnemy;
    },
  },
  {
    name: 'non-object group',
    path: 'waves[0].groups[0]',
    mutate: (content) => {
      wave(content, 0).groups[0] = null as unknown as TestGroup;
    },
  },
  {
    name: 'string weapon domains',
    path: 'weapons[0].validDomains',
    mutate: (content) => {
      weapon(content, 0).validDomains = 'air';
    },
  },
];

describe('canonical content/mvp.json', () => {
  it('parses and exposes the schema v1 roster and defaults', () => {
    const content = expectValid(baseline());
    expect(content.schemaVersion).toBe(1);
    expect(content.gameVersion).toBe('0.1.0');
    expect(content.status.length).toBeGreaterThan(0);
    expect(content.enemies).toHaveLength(24);
    expect(content.weapons).toHaveLength(6);
    expect(content.supports).toHaveLength(4);
    expect(content.waves).toHaveLength(10);
    expect(content.defaults.controlMode).toBe('touch');
    expect(content.defaults.fireMode).toBe('auto');
    expect(content.defaults.touchSensitivity).toBe(1);
    expect(content.defaults.motionSensitivity).toBe(1);
    expect(content.defaults.hybridSensitivity).toBe(0.75);
    expect(content.defaults.reducedMotion).toBe(false);
    expect(content.defaults.selectedSupport).toBe('repair');
    expect(content.arena.maxActiveEnemies).toBe(24);
    expect(content.arena.maxAir).toBe(10);
    expect(content.arena.maxQueued).toBe(100);
  });

  it('schedules every enemy at least once across the ten waves', () => {
    const content = expectValid(baseline());
    const used = new Set(
      content.waves.flatMap((waveContent) =>
        waveContent.groups.map((groupContent) => groupContent.enemyId),
      ),
    );
    expect(used.size).toBe(24);
    for (const enemyContent of content.enemies) {
      expect(used.has(enemyContent.id)).toBe(true);
    }
  });

  it('does not mutate the raw content', () => {
    const content = baseline();
    const before = structuredClone(content);
    const result = parseGameContent(content);
    expect(result.ok).toBe(true);
    expect(content).toEqual(before);
  });
});

describe('root and top-level fields', () => {
  it('rejects non-object roots', () => {
    const values: unknown[] = [null, [], 'content', 42, undefined, new Date()];
    for (const value of values) {
      expectInvalid(value, '$');
    }
  });

  it('rejects a wrong schema version', () => {
    for (const value of [2, '1', 1.5, undefined]) {
      const content = baseline();
      content.schemaVersion = value;
      expectInvalid(content, 'schemaVersion');
    }
  });

  it('rejects empty gameVersion and status', () => {
    const content = baseline();
    content.gameVersion = '';
    content.status = '';
    const errors = expectInvalid(content);
    expect(errors.some((error) => error.path === 'gameVersion')).toBe(true);
    expect(errors.some((error) => error.path === 'status')).toBe(true);
  });

  it('rejects missing top-level fields', () => {
    const content = baseline();
    Reflect.deleteProperty(content, 'arena');
    Reflect.deleteProperty(content, 'enemies');
    const errors = expectInvalid(content);
    expect(errors.some((error) => error.path === 'arena')).toBe(true);
    expect(errors.some((error) => error.path === 'enemies')).toBe(true);
  });

  it('rejects unknown top-level fields', () => {
    const content = baseline();
    setRaw(content, 'meta', { notes: 'unexpected' });
    expectInvalid(content, '$.meta');
  });
});

describe('arena and spawn extents', () => {
  for (const testCase of arenaCases) {
    it(`rejects ${testCase.name}`, () => {
      const content = baseline();
      testCase.mutate(content);
      expectInvalid(content, testCase.path);
    });
  }

  for (const testCase of spawnExtentCases) {
    it(`rejects ${testCase.name}`, () => {
      const content = baseline();
      testCase.mutate(content);
      expectInvalid(content, testCase.path);
    });
  }
});

describe('defaults', () => {
  for (const testCase of defaultsCases) {
    it(`rejects ${testCase.name}`, () => {
      const content = baseline();
      testCase.mutate(content);
      expectInvalid(content, testCase.path);
    });
  }
});

describe('enemies', () => {
  for (const testCase of enemyCases) {
    it(`rejects ${testCase.name}`, () => {
      const content = baseline();
      testCase.mutate(content);
      expectInvalid(content, testCase.path);
    });
  }
});

describe('weapons', () => {
  for (const testCase of weaponCases) {
    it(`rejects ${testCase.name}`, () => {
      const content = baseline();
      testCase.mutate(content);
      expectInvalid(content, testCase.path);
    });
  }
});

describe('supports', () => {
  for (const testCase of supportCases) {
    it(`rejects ${testCase.name}`, () => {
      const content = baseline();
      testCase.mutate(content);
      expectInvalid(content, testCase.path);
    });
  }
});

describe('waves and queue invariants', () => {
  for (const testCase of waveCases) {
    it(`rejects ${testCase.name}`, () => {
      const content = baseline();
      testCase.mutate(content);
      expectInvalid(content, testCase.path);
    });
  }

  it('rejects a wave whose scheduled count exceeds arena.maxQueued', () => {
    const content = baseline();
    group(content, 0, 0).count = 101;
    expectInvalid(content, 'waves[0].groups');
  });

  it('rejects a lowered queue cap that the first wave cannot fit', () => {
    const content = baseline();
    content.arena.maxQueued = 10;
    expectInvalid(content, 'waves[0].groups');
  });

  it('rejects an enemy that no wave schedules', () => {
    const content = baseline();
    for (const waveContent of content.waves) {
      waveContent.groups = waveContent.groups.filter(
        (groupContent) => groupContent.enemyId !== 'ugv-crawler',
      );
    }
    expectInvalid(content, 'waves');
  });
});

describe('roster counts', () => {
  for (const testCase of rosterCases) {
    it(`rejects ${testCase.name}`, () => {
      const content = baseline();
      testCase.mutate(content);
      expectInvalid(content, testCase.path);
    });
  }
});

describe('wrong types and robustness', () => {
  for (const testCase of typeCases) {
    it(`rejects ${testCase.name}`, () => {
      const content = baseline();
      testCase.mutate(content);
      expectInvalid(content, testCase.path);
    });
  }

  it('accumulates errors across the whole document', () => {
    const content = baseline();
    enemy(content, 0).hp = 0;
    weapon(content, 0).magazine = 0;
    support(content, 0).cooldownS = 0;
    group(content, 0, 0).count = 0;
    const errors = expectInvalid(content);
    const paths = errors.map((error) => error.path);
    expect(errors.length).toBeGreaterThanOrEqual(4);
    expect(paths).toContain('enemies[0].hp');
    expect(paths).toContain('weapons[0].magazine');
    expect(paths).toContain('supports[0].cooldownS');
    expect(paths).toContain('waves[0].groups[0].count');
  });

  it('never throws on arbitrary input', () => {
    const values: unknown[] = [
      null,
      undefined,
      0,
      '',
      [],
      {},
      new Date(),
      new Map(),
      {
        schemaVersion: 1,
        arena: null,
        defaults: null,
        enemies: null,
        weapons: null,
        supports: null,
        waves: null,
      },
    ];
    for (const value of values) {
      expect(() => parseGameContent(value)).not.toThrow();
      expect(parseGameContent(value).ok).toBe(false);
    }
  });

  it('never throws on cyclic input', () => {
    const cyclic: Record<string, unknown> = {};
    cyclic.self = cyclic;
    expect(() => parseGameContent(cyclic)).not.toThrow();
    expectInvalid(cyclic, '$.self');
  });

  it('never throws when a property getter throws', () => {
    const hostile = Object.defineProperty({}, 'schemaVersion', {
      enumerable: true,
      get() {
        throw new Error('boom');
      },
    });
    expect(() => parseGameContent(hostile)).not.toThrow();
    expectInvalid(hostile, '$');
  });
});
