import type { AimMode, FireMode } from '../controls/types';
import type { ContentDefaults } from '../content/loader';

export const SETTINGS_STORAGE_KEY = 'bhw.settings.v1';
export const SETTINGS_VERSION = 1;

export interface ControlSettings {
  aimMode: AimMode;
  fireMode: FireMode;
  touchSensitivity: number;
  motionSensitivity: number;
  hybridSensitivity: number;
  reducedMotion: boolean;
  debugVisible: boolean;
}

export const TOUCH_SENSITIVITY_MIN = 0.4;
export const TOUCH_SENSITIVITY_MAX = 2.5;
export const MOTION_SENSITIVITY_MIN = 0.4;
export const MOTION_SENSITIVITY_MAX = 2.0;
export const HYBRID_SENSITIVITY_MIN = 0.25;
export const HYBRID_SENSITIVITY_MAX = 1.5;

function clamp(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

function isAimMode(value: unknown): value is AimMode {
  return value === 'touch' || value === 'motion' || value === 'hybrid';
}

function isFireMode(value: unknown): value is FireMode {
  return value === 'auto' || value === 'manual';
}

export function defaultsFromContent(defaults: ContentDefaults): ControlSettings {
  return {
    aimMode: isAimMode(defaults.controlMode) ? defaults.controlMode : 'touch',
    fireMode: isFireMode(defaults.fireMode) ? defaults.fireMode : 'auto',
    touchSensitivity: clamp(defaults.touchSensitivity, 0.4, 2.5, 1),
    motionSensitivity: clamp(defaults.motionSensitivity, 0.4, 2.0, 1),
    hybridSensitivity: clamp(defaults.hybridSensitivity, 0.25, 1.5, 0.75),
    reducedMotion: defaults.reducedMotion === true,
    debugVisible: false,
  };
}

/**
 * Validate/normalize persisted settings. Older schema versions, corrupt JSON shapes or
 * out-of-range values fall back to safe defaults; never throws.
 */
export function sanitizeSettings(raw: unknown, fallback: ControlSettings): ControlSettings {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return { ...fallback };
  const record = raw as Record<string, unknown>;
  if (record.version !== SETTINGS_VERSION) return { ...fallback };
  return {
    aimMode: isAimMode(record.aimMode) ? record.aimMode : fallback.aimMode,
    fireMode: isFireMode(record.fireMode) ? record.fireMode : fallback.fireMode,
    touchSensitivity: clamp(record.touchSensitivity, 0.4, 2.5, fallback.touchSensitivity),
    motionSensitivity: clamp(record.motionSensitivity, 0.4, 2.0, fallback.motionSensitivity),
    hybridSensitivity: clamp(record.hybridSensitivity, 0.25, 1.5, fallback.hybridSensitivity),
    reducedMotion:
      typeof record.reducedMotion === 'boolean' ? record.reducedMotion : fallback.reducedMotion,
    debugVisible:
      typeof record.debugVisible === 'boolean' ? record.debugVisible : fallback.debugVisible,
  };
}

/** Returns undefined when storage is unavailable (private mode, security error, no window). */
export function getLocalStorage(win: Window | undefined): Storage | undefined {
  if (!win) return undefined;
  try {
    return win.localStorage;
  } catch {
    return undefined;
  }
}

export function loadSettings(
  storage: Storage | undefined,
  fallback: ControlSettings,
): ControlSettings {
  if (!storage) return { ...fallback };
  try {
    const raw = storage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return { ...fallback };
    return sanitizeSettings(JSON.parse(raw) as unknown, fallback);
  } catch {
    return { ...fallback };
  }
}

export function saveSettings(storage: Storage | undefined, settings: ControlSettings): boolean {
  if (!storage) return false;
  try {
    storage.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({
        version: SETTINGS_VERSION,
        aimMode: settings.aimMode,
        fireMode: settings.fireMode,
        touchSensitivity: settings.touchSensitivity,
        motionSensitivity: settings.motionSensitivity,
        hybridSensitivity: settings.hybridSensitivity,
        reducedMotion: settings.reducedMotion,
        debugVisible: settings.debugVisible,
      }),
    );
    return true;
  } catch {
    return false;
  }
}
