import { describe, expect, it } from 'vitest';
import {
  SETTINGS_STORAGE_KEY,
  SETTINGS_VERSION,
  defaultsFromContent,
  getLocalStorage,
  loadSettings,
  sanitizeSettings,
  saveSettings,
  type ControlSettings,
} from '../../src/app/settings';
import type { ContentDefaults } from '../../src/content/loader';

class MemoryStorage implements Storage {
  private readonly map = new Map<string, string>();
  get length(): number {
    return this.map.size;
  }
  clear(): void {
    this.map.clear();
  }
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  key(index: number): string | null {
    return [...this.map.keys()][index] ?? null;
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
}

function contentDefaults(overrides: Partial<ContentDefaults> = {}): ContentDefaults {
  return {
    language: 'auto',
    controlMode: 'touch',
    fireMode: 'auto',
    touchSensitivity: 1,
    motionSensitivity: 1,
    hybridSensitivity: 0.75,
    masterVolume: 0.75,
    sfxVolume: 0.8,
    ambienceVolume: 0.65,
    musicVolume: 0,
    vibration: true,
    reducedMotion: false,
    selectedSupport: 'repair',
    quality: 'auto',
    ...overrides,
  };
}

const fallback: ControlSettings = {
  aimMode: 'touch',
  fireMode: 'auto',
  touchSensitivity: 1,
  motionSensitivity: 1,
  hybridSensitivity: 0.75,
  reducedMotion: false,
  debugVisible: false,
};

describe('settings defaults and sanitization', () => {
  it('derives defaults from canonical content with clamping', () => {
    expect(defaultsFromContent(contentDefaults())).toEqual(fallback);
    const custom = defaultsFromContent(
      contentDefaults({
        controlMode: 'hybrid',
        fireMode: 'manual',
        touchSensitivity: 9,
        motionSensitivity: 0.1,
        hybridSensitivity: -2,
        reducedMotion: true,
      }),
    );
    expect(custom).toEqual({
      aimMode: 'hybrid',
      fireMode: 'manual',
      touchSensitivity: 2.5,
      motionSensitivity: 0.4,
      hybridSensitivity: 0.25,
      reducedMotion: true,
      debugVisible: false,
    });
  });

  it('falls back on invalid mode values from content', () => {
    const settings = defaultsFromContent({
      ...contentDefaults(),
      controlMode: 'joystick' as unknown as ContentDefaults['controlMode'],
      fireMode: 'burst' as unknown as ContentDefaults['fireMode'],
    });
    expect(settings.aimMode).toBe('touch');
    expect(settings.fireMode).toBe('auto');
  });

  it('rejects corrupt shapes and older versions back to full fallback', () => {
    expect(sanitizeSettings(null, fallback)).toEqual(fallback);
    expect(sanitizeSettings([], fallback)).toEqual(fallback);
    expect(sanitizeSettings({ version: 0, aimMode: 'hybrid' }, fallback)).toEqual(fallback);
    expect(sanitizeSettings({ aimMode: 'hybrid' }, fallback)).toEqual(fallback);
  });

  it('normalizes valid-version records field by field', () => {
    const result = sanitizeSettings(
      {
        version: SETTINGS_VERSION,
        aimMode: 'hybrid',
        fireMode: 'manual',
        touchSensitivity: 100,
        motionSensitivity: -5,
        hybridSensitivity: Number.NaN,
        reducedMotion: true,
        debugVisible: 'yes',
        extra: 'ignored',
      },
      fallback,
    );
    expect(result).toEqual({
      aimMode: 'hybrid',
      fireMode: 'manual',
      touchSensitivity: 2.5,
      motionSensitivity: 0.4,
      hybridSensitivity: 0.75,
      reducedMotion: true,
      debugVisible: false,
    });
    expect(sanitizeSettings({ version: SETTINGS_VERSION, aimMode: 'nope' }, fallback).aimMode).toBe(
      'touch',
    );
  });
});

describe('settings storage', () => {
  it('round-trips versioned settings without PII', () => {
    const storage = new MemoryStorage();
    const settings: ControlSettings = {
      aimMode: 'motion',
      fireMode: 'manual',
      touchSensitivity: 1.35,
      motionSensitivity: 1.5,
      hybridSensitivity: 0.9,
      reducedMotion: true,
      debugVisible: true,
    };
    expect(saveSettings(storage, settings)).toBe(true);
    const raw = storage.getItem(SETTINGS_STORAGE_KEY);
    expect(raw).not.toBeNull();
    const parsed = JSON.parse(raw ?? '{}') as Record<string, unknown>;
    expect(parsed.version).toBe(SETTINGS_VERSION);
    expect(Object.keys(parsed).sort()).toEqual(
      [
        'aimMode',
        'debugVisible',
        'fireMode',
        'hybridSensitivity',
        'motionSensitivity',
        'reducedMotion',
        'touchSensitivity',
        'version',
      ].sort(),
    );
    expect(loadSettings(storage, fallback)).toEqual(settings);
  });

  it('returns defaults for missing, corrupt or unavailable storage', () => {
    const storage = new MemoryStorage();
    expect(loadSettings(storage, fallback)).toEqual(fallback);
    storage.setItem(SETTINGS_STORAGE_KEY, '{not json');
    expect(loadSettings(storage, fallback)).toEqual(fallback);
    storage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify({ version: 99, aimMode: 'motion' }));
    expect(loadSettings(storage, fallback)).toEqual(fallback);
    expect(loadSettings(undefined, fallback)).toEqual(fallback);
    expect(getLocalStorage(undefined)).toBeUndefined();
  });

  it('never throws when storage access or writes fail', () => {
    const throwingStorage: Storage = {
      length: 0,
      clear: () => {},
      getItem: () => {
        throw new Error('blocked');
      },
      key: () => null,
      removeItem: () => {},
      setItem: () => {
        throw new Error('quota');
      },
    };
    expect(loadSettings(throwingStorage, fallback)).toEqual(fallback);
    expect(saveSettings(throwingStorage, fallback)).toBe(false);
    expect(saveSettings(undefined, fallback)).toBe(false);

    const fakeWindow = {} as Window;
    Object.defineProperty(fakeWindow, 'localStorage', {
      get() {
        throw new Error('security');
      },
    });
    expect(getLocalStorage(fakeWindow)).toBeUndefined();
  });
});
