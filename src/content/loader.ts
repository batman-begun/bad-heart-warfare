/**
 * Schema v1 content loader/validator for content/mvp.json.
 *
 * Pure TypeScript with no DOM or Node imports so it can run in the browser.
 * `parseGameContent` validates the complete document, accumulates path-based
 * errors instead of stopping at the first failure, never mutates its input,
 * and never throws. Invalid content is rejected rather than defaulted or
 * partially accepted.
 */

export interface ContentValidationError {
  path: string;
  message: string;
}

export const DOMAINS = ['ground', 'air', 'sea'] as const;
export type Domain = (typeof DOMAINS)[number];

export const ENEMY_BEHAVIORS = [
  'walker',
  'vehicle',
  'heavy',
  'rush',
  'flyby',
  'carrier',
  'vessel',
] as const;
export type EnemyBehavior = (typeof ENEMY_BEHAVIORS)[number];

export const WEAPON_MODES = ['rapid', 'burst', 'lock', 'beam', 'charge'] as const;
export type WeaponMode = (typeof WEAPON_MODES)[number];

export const PROJECTILE_KINDS = ['trace', 'visual-seeking', 'beam'] as const;
export type ProjectileKind = (typeof PROJECTILE_KINDS)[number];

export const SUPPORT_EFFECTS = [
  'hp',
  'robot-stun',
  'incoming-arcade-damage-reduction',
  'visible-target-damage',
] as const;
export type SupportEffect = (typeof SUPPORT_EFFECTS)[number];

export const WEATHER_KINDS = ['clear', 'dusk', 'storm'] as const;
export type WeatherKind = (typeof WEATHER_KINDS)[number];

export const AIM_MODES = ['touch', 'motion', 'hybrid'] as const;
export type AimMode = (typeof AIM_MODES)[number];

export const FIRE_MODES = ['auto', 'manual'] as const;
export type FireMode = (typeof FIRE_MODES)[number];

export const LANGUAGES = ['auto', 'en', 'vi'] as const;
export type Language = (typeof LANGUAGES)[number];

export const QUALITY_TIERS = ['auto', 'low', 'medium', 'high'] as const;
export type QualityTier = (typeof QUALITY_TIERS)[number];

export interface ArenaSpawnExtents {
  ground: [number, number];
  air: [number, number];
  sea: [number, number];
}

export interface ArenaContent {
  id: string;
  radius: number;
  spawnExtents: ArenaSpawnExtents;
  defenseBoundary: number;
  playerHp: number;
  betweenWaveRepair: number;
  maxActiveEnemies: number;
  maxAir: number;
  maxQueued: number;
  rearmAmmo: boolean;
  seed: number;
}

export interface ContentDefaults {
  language: Language;
  controlMode: AimMode;
  fireMode: FireMode;
  touchSensitivity: number;
  motionSensitivity: number;
  hybridSensitivity: number;
  masterVolume: number;
  sfxVolume: number;
  ambienceVolume: number;
  musicVolume: number;
  vibration: boolean;
  reducedMotion: boolean;
  selectedSupport: string;
  quality: QualityTier;
}

export interface EnemyContent {
  id: string;
  name: string;
  domain: Domain;
  behavior: EnemyBehavior;
  hp: number;
  speed: number;
  damage: number;
  attackIntervalS: number;
  hitRadius: number;
  score: number;
  audioFamily: string;
  robotic: boolean;
  visualRef: string;
  unlockWave?: number;
}

export interface WeaponContent {
  id: string;
  name: string;
  mode: WeaponMode;
  damage: number;
  shotsPerS: number;
  magazine: number;
  reloadS: number;
  heatPerShot: number;
  coolPerS: number;
  range: number;
  projectile: ProjectileKind;
  validDomains: Domain[];
  audioFamily: string;
  unlockWave: number;
  lockS?: number;
  chargeS?: number;
}

export interface SupportContent {
  id: string;
  name: string;
  cooldownS: number;
  effect: SupportEffect;
  magnitude: number;
  durationS: number;
  unlockWave: number;
}

export interface WaveGroupContent {
  startS: number;
  enemyId: string;
  count: number;
  intervalS: number;
}

export interface WaveContent {
  wave: number;
  name: string;
  groups: WaveGroupContent[];
  weather: WeatherKind;
  maxDurationS: number;
  intermissionS: number;
}

export interface GameContent {
  schemaVersion: 1;
  gameVersion: string;
  status: string;
  arena: ArenaContent;
  defaults: ContentDefaults;
  weapons: WeaponContent[];
  supports: SupportContent[];
  enemies: EnemyContent[];
  waves: WaveContent[];
}

export type ContentParseResult =
  { ok: true; value: GameContent } | { ok: false; errors: ContentValidationError[] };

const TOP_LEVEL_KEYS = [
  'schemaVersion',
  'gameVersion',
  'status',
  'arena',
  'defaults',
  'weapons',
  'supports',
  'enemies',
  'waves',
] as const;

const ARENA_KEYS = [
  'id',
  'radius',
  'spawnExtents',
  'defenseBoundary',
  'playerHp',
  'betweenWaveRepair',
  'maxActiveEnemies',
  'maxAir',
  'maxQueued',
  'rearmAmmo',
  'seed',
] as const;

const DEFAULTS_KEYS = [
  'language',
  'controlMode',
  'fireMode',
  'touchSensitivity',
  'motionSensitivity',
  'hybridSensitivity',
  'masterVolume',
  'sfxVolume',
  'ambienceVolume',
  'musicVolume',
  'vibration',
  'reducedMotion',
  'selectedSupport',
  'quality',
] as const;

const ENEMY_KEYS = [
  'id',
  'name',
  'domain',
  'behavior',
  'hp',
  'speed',
  'damage',
  'attackIntervalS',
  'hitRadius',
  'score',
  'audioFamily',
  'robotic',
  'visualRef',
  'unlockWave',
] as const;

const WEAPON_KEYS = [
  'id',
  'name',
  'mode',
  'damage',
  'shotsPerS',
  'magazine',
  'reloadS',
  'heatPerShot',
  'coolPerS',
  'range',
  'projectile',
  'validDomains',
  'audioFamily',
  'unlockWave',
  'lockS',
  'chargeS',
] as const;

const SUPPORT_KEYS = [
  'id',
  'name',
  'cooldownS',
  'effect',
  'magnitude',
  'durationS',
  'unlockWave',
] as const;

const WAVE_KEYS = ['wave', 'name', 'groups', 'weather', 'maxDurationS', 'intermissionS'] as const;

const GROUP_KEYS = ['startS', 'enemyId', 'count', 'intervalS'] as const;

export const REQUIRED_ROSTER_COUNTS = {
  enemies: 24,
  weapons: 6,
  supports: 4,
  waves: 10,
} as const;

interface ValidationContext {
  errors: ContentValidationError[];
}

function addError(ctx: ValidationContext, path: string, message: string): void {
  ctx.errors.push({ path, message });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  try {
    const proto: unknown = Object.getPrototypeOf(value);
    return proto === Object.prototype || proto === null;
  } catch {
    return false;
  }
}

function hasOwn(record: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(record, key);
}

function ownKeys(record: Record<string, unknown>): string[] {
  try {
    return Object.keys(record);
  } catch {
    return [];
  }
}

function checkUnknownKeys(
  ctx: ValidationContext,
  record: Record<string, unknown>,
  path: string,
  allowed: readonly string[],
): void {
  const allowedKeys = new Set<string>(allowed);
  for (const key of ownKeys(record)) {
    if (!allowedKeys.has(key)) {
      addError(ctx, `${path}.${key}`, `unknown field "${key}"`);
    }
  }
}

function recordValue(
  ctx: ValidationContext,
  value: unknown,
  path: string,
): Record<string, unknown> | undefined {
  if (!isRecord(value)) {
    addError(ctx, path, 'must be a plain object');
    return undefined;
  }
  return value;
}

function arrayValue(ctx: ValidationContext, value: unknown, path: string): unknown[] | undefined {
  if (!Array.isArray(value)) {
    addError(ctx, path, 'must be an array');
    return undefined;
  }
  return value;
}

function nonEmptyString(ctx: ValidationContext, value: unknown, path: string): string | undefined {
  if (typeof value !== 'string' || value.trim().length === 0) {
    addError(ctx, path, 'must be a non-empty string');
    return undefined;
  }
  return value;
}

function booleanValue(ctx: ValidationContext, value: unknown, path: string): boolean | undefined {
  if (typeof value !== 'boolean') {
    addError(ctx, path, 'must be a boolean');
    return undefined;
  }
  return value;
}

function finiteNumber(ctx: ValidationContext, value: unknown, path: string): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    addError(ctx, path, 'must be a finite number');
    return undefined;
  }
  return value;
}

function positiveNumber(ctx: ValidationContext, value: unknown, path: string): number | undefined {
  const parsed = finiteNumber(ctx, value, path);
  if (parsed === undefined) {
    return undefined;
  }
  if (parsed <= 0) {
    addError(ctx, path, 'must be > 0');
    return undefined;
  }
  return parsed;
}

function nonNegativeNumber(
  ctx: ValidationContext,
  value: unknown,
  path: string,
): number | undefined {
  const parsed = finiteNumber(ctx, value, path);
  if (parsed === undefined) {
    return undefined;
  }
  if (parsed < 0) {
    addError(ctx, path, 'must be >= 0');
    return undefined;
  }
  return parsed;
}

function numberInRange(
  ctx: ValidationContext,
  value: unknown,
  path: string,
  min: number,
  max: number,
): number | undefined {
  const parsed = finiteNumber(ctx, value, path);
  if (parsed === undefined) {
    return undefined;
  }
  if (parsed < min || parsed > max) {
    addError(ctx, path, `must be between ${min} and ${max}`);
    return undefined;
  }
  return parsed;
}

function integerValue(
  ctx: ValidationContext,
  value: unknown,
  path: string,
  min?: number,
  max?: number,
): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    addError(ctx, path, 'must be a finite integer');
    return undefined;
  }
  if (!Number.isInteger(value)) {
    addError(ctx, path, 'must be an integer');
    return undefined;
  }
  if (min !== undefined && value < min) {
    addError(ctx, path, `must be >= ${min}`);
    return undefined;
  }
  if (max !== undefined && value > max) {
    addError(ctx, path, `must be <= ${max}`);
    return undefined;
  }
  return value;
}

function enumValue<T extends string>(
  ctx: ValidationContext,
  value: unknown,
  path: string,
  allowed: readonly T[],
): T | undefined {
  if (typeof value !== 'string' || !allowed.some((candidate) => candidate === value)) {
    addError(ctx, path, `must be one of: ${allowed.join(', ')}`);
    return undefined;
  }
  return value as T;
}

function validateSpawnExtents(
  ctx: ValidationContext,
  extents: Record<string, unknown>,
  radius: number | undefined,
  defenseBoundary: number | undefined,
): void {
  const path = 'arena.spawnExtents';
  checkUnknownKeys(ctx, extents, path, DOMAINS);
  for (const domain of DOMAINS) {
    const domainPath = `${path}.${domain}`;
    const pair = arrayValue(ctx, extents[domain], domainPath);
    if (pair === undefined) {
      continue;
    }
    if (pair.length !== 2) {
      addError(ctx, domainPath, 'must contain exactly [min, max]');
      continue;
    }
    const min = finiteNumber(ctx, pair[0], `${domainPath}[0]`);
    const max = finiteNumber(ctx, pair[1], `${domainPath}[1]`);
    if (min !== undefined && min <= 0) {
      addError(ctx, `${domainPath}[0]`, 'must be > 0');
    }
    if (min !== undefined && max !== undefined && min > max) {
      addError(ctx, domainPath, 'min must be <= max');
    }
    if (max !== undefined && radius !== undefined && max > radius) {
      addError(ctx, `${domainPath}[1]`, `must be <= arena.radius (${radius})`);
    }
    if (min !== undefined && defenseBoundary !== undefined && min <= defenseBoundary) {
      addError(ctx, `${domainPath}[0]`, `must be > arena.defenseBoundary (${defenseBoundary})`);
    }
  }
}

function validateArena(ctx: ValidationContext, value: unknown): number | undefined {
  const arena = recordValue(ctx, value, 'arena');
  if (arena === undefined) {
    return undefined;
  }
  checkUnknownKeys(ctx, arena, 'arena', ARENA_KEYS);
  nonEmptyString(ctx, arena.id, 'arena.id');
  const radius = positiveNumber(ctx, arena.radius, 'arena.radius');
  const defenseBoundary = positiveNumber(ctx, arena.defenseBoundary, 'arena.defenseBoundary');
  if (defenseBoundary !== undefined && radius !== undefined && defenseBoundary >= radius) {
    addError(ctx, 'arena.defenseBoundary', `must be < arena.radius (${radius})`);
  }
  const spawnExtents = recordValue(ctx, arena.spawnExtents, 'arena.spawnExtents');
  if (spawnExtents !== undefined) {
    validateSpawnExtents(ctx, spawnExtents, radius, defenseBoundary);
  }
  positiveNumber(ctx, arena.playerHp, 'arena.playerHp');
  nonNegativeNumber(ctx, arena.betweenWaveRepair, 'arena.betweenWaveRepair');
  const maxActive = integerValue(ctx, arena.maxActiveEnemies, 'arena.maxActiveEnemies', 1);
  const maxAir = integerValue(ctx, arena.maxAir, 'arena.maxAir', 1);
  if (maxAir !== undefined && maxActive !== undefined && maxAir > maxActive) {
    addError(ctx, 'arena.maxAir', `must be <= arena.maxActiveEnemies (${maxActive})`);
  }
  const maxQueued = integerValue(ctx, arena.maxQueued, 'arena.maxQueued', 0);
  booleanValue(ctx, arena.rearmAmmo, 'arena.rearmAmmo');
  integerValue(ctx, arena.seed, 'arena.seed');
  return maxQueued;
}

function validateDefaults(ctx: ValidationContext, value: unknown): string | undefined {
  const defaults = recordValue(ctx, value, 'defaults');
  if (defaults === undefined) {
    return undefined;
  }
  checkUnknownKeys(ctx, defaults, 'defaults', DEFAULTS_KEYS);
  enumValue(ctx, defaults.language, 'defaults.language', LANGUAGES);
  enumValue(ctx, defaults.controlMode, 'defaults.controlMode', AIM_MODES);
  enumValue(ctx, defaults.fireMode, 'defaults.fireMode', FIRE_MODES);
  numberInRange(ctx, defaults.touchSensitivity, 'defaults.touchSensitivity', 0.4, 2.5);
  numberInRange(ctx, defaults.motionSensitivity, 'defaults.motionSensitivity', 0.4, 2);
  numberInRange(ctx, defaults.hybridSensitivity, 'defaults.hybridSensitivity', 0.25, 1.5);
  numberInRange(ctx, defaults.masterVolume, 'defaults.masterVolume', 0, 1);
  numberInRange(ctx, defaults.sfxVolume, 'defaults.sfxVolume', 0, 1);
  numberInRange(ctx, defaults.ambienceVolume, 'defaults.ambienceVolume', 0, 1);
  numberInRange(ctx, defaults.musicVolume, 'defaults.musicVolume', 0, 1);
  booleanValue(ctx, defaults.vibration, 'defaults.vibration');
  booleanValue(ctx, defaults.reducedMotion, 'defaults.reducedMotion');
  const selectedSupport = nonEmptyString(ctx, defaults.selectedSupport, 'defaults.selectedSupport');
  enumValue(ctx, defaults.quality, 'defaults.quality', QUALITY_TIERS);
  return selectedSupport;
}

function validateDomainList(ctx: ValidationContext, value: unknown, path: string): void {
  const domains = arrayValue(ctx, value, path);
  if (domains === undefined) {
    return;
  }
  if (domains.length === 0) {
    addError(ctx, path, 'must contain at least one domain');
    return;
  }
  const seen = new Set<string>();
  for (let index = 0; index < domains.length; index += 1) {
    const domain = enumValue(ctx, domains[index], `${path}[${index}]`, DOMAINS);
    if (domain === undefined) {
      continue;
    }
    if (seen.has(domain)) {
      addError(ctx, `${path}[${index}]`, `duplicate domain "${domain}"`);
    } else {
      seen.add(domain);
    }
  }
}

function validateWeapons(ctx: ValidationContext, value: unknown): void {
  const weapons = arrayValue(ctx, value, 'weapons');
  if (weapons === undefined) {
    return;
  }
  if (weapons.length !== REQUIRED_ROSTER_COUNTS.weapons) {
    addError(
      ctx,
      'weapons',
      `must contain exactly ${REQUIRED_ROSTER_COUNTS.weapons} weapons (found ${weapons.length})`,
    );
  }
  const firstIndex = new Map<string, number>();
  for (let index = 0; index < weapons.length; index += 1) {
    const path = `weapons[${index}]`;
    const weapon = recordValue(ctx, weapons[index], path);
    if (weapon === undefined) {
      continue;
    }
    checkUnknownKeys(ctx, weapon, path, WEAPON_KEYS);
    const id = nonEmptyString(ctx, weapon.id, `${path}.id`);
    if (id !== undefined) {
      const first = firstIndex.get(id);
      if (first !== undefined) {
        addError(
          ctx,
          `${path}.id`,
          `duplicate weapon id "${id}" (first defined at weapons[${first}])`,
        );
      } else {
        firstIndex.set(id, index);
      }
    }
    nonEmptyString(ctx, weapon.name, `${path}.name`);
    const mode = enumValue(ctx, weapon.mode, `${path}.mode`, WEAPON_MODES);
    positiveNumber(ctx, weapon.damage, `${path}.damage`);
    positiveNumber(ctx, weapon.shotsPerS, `${path}.shotsPerS`);
    integerValue(ctx, weapon.magazine, `${path}.magazine`, 1);
    positiveNumber(ctx, weapon.reloadS, `${path}.reloadS`);
    nonNegativeNumber(ctx, weapon.heatPerShot, `${path}.heatPerShot`);
    positiveNumber(ctx, weapon.coolPerS, `${path}.coolPerS`);
    positiveNumber(ctx, weapon.range, `${path}.range`);
    enumValue(ctx, weapon.projectile, `${path}.projectile`, PROJECTILE_KINDS);
    validateDomainList(ctx, weapon.validDomains, `${path}.validDomains`);
    nonEmptyString(ctx, weapon.audioFamily, `${path}.audioFamily`);
    integerValue(ctx, weapon.unlockWave, `${path}.unlockWave`, 1, 10);
    if (mode === 'lock') {
      positiveNumber(ctx, weapon.lockS, `${path}.lockS`);
      if (hasOwn(weapon, 'chargeS')) {
        addError(ctx, `${path}.chargeS`, 'must not be present when mode is "lock"');
      }
    } else if (mode === 'charge') {
      positiveNumber(ctx, weapon.chargeS, `${path}.chargeS`);
      if (hasOwn(weapon, 'lockS')) {
        addError(ctx, `${path}.lockS`, 'must not be present when mode is "charge"');
      }
    } else if (mode !== undefined) {
      if (hasOwn(weapon, 'lockS')) {
        addError(ctx, `${path}.lockS`, 'is only valid when mode is "lock"');
      }
      if (hasOwn(weapon, 'chargeS')) {
        addError(ctx, `${path}.chargeS`, 'is only valid when mode is "charge"');
      }
    }
  }
}

function validateSupports(ctx: ValidationContext, value: unknown): Set<string> | null {
  const supports = arrayValue(ctx, value, 'supports');
  if (supports === undefined) {
    return null;
  }
  if (supports.length !== REQUIRED_ROSTER_COUNTS.supports) {
    addError(
      ctx,
      'supports',
      `must contain exactly ${REQUIRED_ROSTER_COUNTS.supports} supports (found ${supports.length})`,
    );
  }
  const ids = new Set<string>();
  const firstIndex = new Map<string, number>();
  for (let index = 0; index < supports.length; index += 1) {
    const path = `supports[${index}]`;
    const support = recordValue(ctx, supports[index], path);
    if (support === undefined) {
      continue;
    }
    checkUnknownKeys(ctx, support, path, SUPPORT_KEYS);
    const id = nonEmptyString(ctx, support.id, `${path}.id`);
    if (id !== undefined) {
      const first = firstIndex.get(id);
      if (first !== undefined) {
        addError(
          ctx,
          `${path}.id`,
          `duplicate support id "${id}" (first defined at supports[${first}])`,
        );
      } else {
        firstIndex.set(id, index);
        ids.add(id);
      }
    }
    nonEmptyString(ctx, support.name, `${path}.name`);
    positiveNumber(ctx, support.cooldownS, `${path}.cooldownS`);
    const effect = enumValue(ctx, support.effect, `${path}.effect`, SUPPORT_EFFECTS);
    const magnitude = nonNegativeNumber(ctx, support.magnitude, `${path}.magnitude`);
    const duration = nonNegativeNumber(ctx, support.durationS, `${path}.durationS`);
    integerValue(ctx, support.unlockWave, `${path}.unlockWave`, 1, 10);
    if (effect === 'hp' && magnitude !== undefined && magnitude <= 0) {
      addError(ctx, `${path}.magnitude`, 'must be > 0 for effect "hp"');
    }
    if (effect === 'visible-target-damage' && magnitude !== undefined && magnitude <= 0) {
      addError(ctx, `${path}.magnitude`, 'must be > 0 for effect "visible-target-damage"');
    }
    if (
      effect === 'incoming-arcade-damage-reduction' &&
      magnitude !== undefined &&
      (magnitude <= 0 || magnitude > 1)
    ) {
      addError(ctx, `${path}.magnitude`, 'must be > 0 and <= 1 for damage reduction');
    }
    if (
      (effect === 'robot-stun' || effect === 'incoming-arcade-damage-reduction') &&
      duration !== undefined &&
      duration <= 0
    ) {
      addError(ctx, `${path}.durationS`, 'must be > 0 for a timed effect');
    }
  }
  return ids;
}

function validateEnemies(ctx: ValidationContext, value: unknown): Set<string> | null {
  const enemies = arrayValue(ctx, value, 'enemies');
  if (enemies === undefined) {
    return null;
  }
  if (enemies.length !== REQUIRED_ROSTER_COUNTS.enemies) {
    addError(
      ctx,
      'enemies',
      `must contain exactly ${REQUIRED_ROSTER_COUNTS.enemies} enemies (found ${enemies.length})`,
    );
  }
  const ids = new Set<string>();
  const firstIndex = new Map<string, number>();
  for (let index = 0; index < enemies.length; index += 1) {
    const path = `enemies[${index}]`;
    const enemy = recordValue(ctx, enemies[index], path);
    if (enemy === undefined) {
      continue;
    }
    checkUnknownKeys(ctx, enemy, path, ENEMY_KEYS);
    const id = nonEmptyString(ctx, enemy.id, `${path}.id`);
    if (id !== undefined) {
      const first = firstIndex.get(id);
      if (first !== undefined) {
        addError(
          ctx,
          `${path}.id`,
          `duplicate enemy id "${id}" (first defined at enemies[${first}])`,
        );
      } else {
        firstIndex.set(id, index);
        ids.add(id);
      }
    }
    nonEmptyString(ctx, enemy.name, `${path}.name`);
    enumValue(ctx, enemy.domain, `${path}.domain`, DOMAINS);
    const behavior = enumValue(ctx, enemy.behavior, `${path}.behavior`, ENEMY_BEHAVIORS);
    positiveNumber(ctx, enemy.hp, `${path}.hp`);
    positiveNumber(ctx, enemy.speed, `${path}.speed`);
    positiveNumber(ctx, enemy.damage, `${path}.damage`);
    const attackInterval = nonNegativeNumber(ctx, enemy.attackIntervalS, `${path}.attackIntervalS`);
    if (behavior === 'rush' && attackInterval !== undefined && attackInterval !== 0) {
      addError(ctx, `${path}.attackIntervalS`, 'must be 0 for behavior "rush"');
    }
    if (
      behavior !== undefined &&
      behavior !== 'rush' &&
      attackInterval !== undefined &&
      attackInterval <= 0
    ) {
      addError(ctx, `${path}.attackIntervalS`, `must be > 0 for behavior "${behavior}"`);
    }
    positiveNumber(ctx, enemy.hitRadius, `${path}.hitRadius`);
    positiveNumber(ctx, enemy.score, `${path}.score`);
    nonEmptyString(ctx, enemy.audioFamily, `${path}.audioFamily`);
    booleanValue(ctx, enemy.robotic, `${path}.robotic`);
    nonEmptyString(ctx, enemy.visualRef, `${path}.visualRef`);
    if (hasOwn(enemy, 'unlockWave')) {
      integerValue(ctx, enemy.unlockWave, `${path}.unlockWave`, 1, 10);
    }
  }
  return ids;
}

function validateWaves(
  ctx: ValidationContext,
  value: unknown,
  enemyIds: Set<string> | null,
  maxQueued: number | undefined,
): void {
  const waves = arrayValue(ctx, value, 'waves');
  if (waves === undefined) {
    return;
  }
  if (waves.length !== REQUIRED_ROSTER_COUNTS.waves) {
    addError(
      ctx,
      'waves',
      `must contain exactly ${REQUIRED_ROSTER_COUNTS.waves} waves (found ${waves.length})`,
    );
  }
  const firstWaveIndex = new Map<number, number>();
  const usedEnemyIds = new Set<string>();
  for (let index = 0; index < waves.length; index += 1) {
    const path = `waves[${index}]`;
    const wave = recordValue(ctx, waves[index], path);
    if (wave === undefined) {
      continue;
    }
    checkUnknownKeys(ctx, wave, path, WAVE_KEYS);
    const waveNumber = integerValue(ctx, wave.wave, `${path}.wave`, 1, 10);
    if (waveNumber !== undefined) {
      const first = firstWaveIndex.get(waveNumber);
      if (first !== undefined) {
        addError(
          ctx,
          `${path}.wave`,
          `duplicate wave number ${waveNumber} (first defined at waves[${first}])`,
        );
      } else {
        firstWaveIndex.set(waveNumber, index);
      }
    }
    nonEmptyString(ctx, wave.name, `${path}.name`);
    enumValue(ctx, wave.weather, `${path}.weather`, WEATHER_KINDS);
    const maxDuration = positiveNumber(ctx, wave.maxDurationS, `${path}.maxDurationS`);
    nonNegativeNumber(ctx, wave.intermissionS, `${path}.intermissionS`);
    const groups = arrayValue(ctx, wave.groups, `${path}.groups`);
    if (groups === undefined) {
      continue;
    }
    if (groups.length === 0) {
      addError(ctx, `${path}.groups`, 'must contain at least one group');
    }
    let scheduled = 0;
    let allCountsValid = groups.length > 0;
    for (let groupIndex = 0; groupIndex < groups.length; groupIndex += 1) {
      const groupPath = `${path}.groups[${groupIndex}]`;
      const group = recordValue(ctx, groups[groupIndex], groupPath);
      if (group === undefined) {
        allCountsValid = false;
        continue;
      }
      checkUnknownKeys(ctx, group, groupPath, GROUP_KEYS);
      const start = nonNegativeNumber(ctx, group.startS, `${groupPath}.startS`);
      if (start !== undefined && maxDuration !== undefined && start >= maxDuration) {
        addError(ctx, `${groupPath}.startS`, `must be < maxDurationS (${maxDuration})`);
      }
      const enemyId = nonEmptyString(ctx, group.enemyId, `${groupPath}.enemyId`);
      if (enemyId !== undefined) {
        usedEnemyIds.add(enemyId);
        if (enemyIds !== null && !enemyIds.has(enemyId)) {
          addError(ctx, `${groupPath}.enemyId`, `unknown enemy id "${enemyId}"`);
        }
      }
      const count = integerValue(ctx, group.count, `${groupPath}.count`, 1);
      if (count === undefined) {
        allCountsValid = false;
      } else {
        scheduled += count;
      }
      const interval = positiveNumber(ctx, group.intervalS, `${groupPath}.intervalS`);
      if (
        start !== undefined &&
        count !== undefined &&
        interval !== undefined &&
        maxDuration !== undefined
      ) {
        const lastSpawnS = start + (count - 1) * interval;
        if (!Number.isFinite(lastSpawnS)) {
          addError(ctx, groupPath, 'last spawn time must be finite');
        } else if (lastSpawnS >= maxDuration) {
          addError(
            ctx,
            groupPath,
            `last spawn at ${lastSpawnS}s must be < maxDurationS (${maxDuration})`,
          );
        }
      }
    }
    if (allCountsValid && maxQueued !== undefined && scheduled > maxQueued) {
      addError(
        ctx,
        `${path}.groups`,
        `scheduled ${scheduled} enemies exceeds arena.maxQueued (${maxQueued})`,
      );
    }
  }
  for (let waveNumber = 1; waveNumber <= REQUIRED_ROSTER_COUNTS.waves; waveNumber += 1) {
    if (!firstWaveIndex.has(waveNumber)) {
      addError(ctx, 'waves', `missing wave number ${waveNumber}`);
    }
  }
  if (enemyIds !== null) {
    for (const id of enemyIds) {
      if (!usedEnemyIds.has(id)) {
        addError(ctx, 'waves', `enemy "${id}" is not referenced by any wave group`);
      }
    }
  }
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function parseGameContentUnsafe(raw: unknown): ContentParseResult {
  const ctx: ValidationContext = { errors: [] };
  if (!isRecord(raw)) {
    addError(ctx, '$', 'content must be a plain object');
    return { ok: false, errors: ctx.errors };
  }
  checkUnknownKeys(ctx, raw, '$', TOP_LEVEL_KEYS);
  if (raw.schemaVersion !== 1) {
    addError(ctx, 'schemaVersion', 'must be the number 1');
  }
  nonEmptyString(ctx, raw.gameVersion, 'gameVersion');
  nonEmptyString(ctx, raw.status, 'status');
  const maxQueued = validateArena(ctx, raw.arena);
  const selectedSupport = validateDefaults(ctx, raw.defaults);
  validateWeapons(ctx, raw.weapons);
  const supportIds = validateSupports(ctx, raw.supports);
  const enemyIds = validateEnemies(ctx, raw.enemies);
  validateWaves(ctx, raw.waves, enemyIds, maxQueued);
  if (selectedSupport !== undefined && supportIds !== null && !supportIds.has(selectedSupport)) {
    addError(ctx, 'defaults.selectedSupport', `unknown support id "${selectedSupport}"`);
  }
  if (ctx.errors.length > 0) {
    return { ok: false, errors: ctx.errors };
  }
  return { ok: true, value: raw as unknown as GameContent };
}

export function parseGameContent(raw: unknown): ContentParseResult {
  try {
    return parseGameContentUnsafe(raw);
  } catch (error) {
    return {
      ok: false,
      errors: [
        { path: '$', message: `content validation failed unexpectedly: ${describeError(error)}` },
      ],
    };
  }
}
