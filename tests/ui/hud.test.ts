import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SensorStatus } from '../../src/controls/types';
import { createHud, type HudCallbacks, type HudDebugInfo, type HudModel } from '../../src/ui/hud';

type ModelOverrides = Partial<Omit<HudModel, 'sensor' | 'debug'>> & {
  sensor?: Partial<SensorStatus>;
  debug?: Partial<HudDebugInfo>;
};

let root: HTMLElement;
let callbacks: HudCallbacks;

function baseSensor(): SensorStatus {
  return {
    permission: 'unknown',
    state: 'off',
    sampleRateHz: 0,
    validSamples: 0,
    lastSampleAgeMs: null,
    calibrated: false,
    message: '',
  };
}

function baseDebug(): HudDebugInfo {
  return {
    fps: 0,
    frameMsP50: 0,
    frameMsP95: 0,
    drawCalls: 0,
    triangles: 0,
    pointerType: 'none',
    aimingContact: false,
    manualFireHeld: false,
    aiming: false,
    fireIntent: false,
    sensorPermission: 'unknown',
    sensorState: 'off',
    sensorSampleRateHz: 0,
    sensorValidSamples: 0,
    sensorLastAgeMs: null,
    sensorCalibrated: false,
    yawDeg: 0,
    pitchDeg: 0,
  };
}

function baseModel(): HudModel {
  return {
    phase: 'idle',
    aimMode: 'touch',
    fireMode: 'auto',
    sensor: baseSensor(),
    yawDeg: 0,
    pitchDeg: 0,
    touchSensitivity: 1,
    motionSensitivity: 1,
    hybridSensitivity: 0.75,
    fireIntent: false,
    aiming: false,
    notice: null,
    reducedMotion: false,
    debugVisible: false,
    debug: baseDebug(),
  };
}

function makeModel(overrides: ModelOverrides = {}): HudModel {
  const base = baseModel();
  return {
    ...base,
    ...overrides,
    sensor: { ...base.sensor, ...overrides.sensor },
    debug: { ...base.debug, ...overrides.debug },
  };
}

function makeCallbacks(): HudCallbacks {
  return {
    onStart: vi.fn(),
    onPause: vi.fn(),
    onResume: vi.fn(),
    onRestart: vi.fn(),
    onAimModeChange: vi.fn(),
    onFireModeChange: vi.fn(),
    onEnableMotion: vi.fn(),
    onCalibrate: vi.fn(),
    onSensitivityChange: vi.fn(),
    onReducedMotionChange: vi.fn(),
    onDebugVisibleChange: vi.fn(),
  };
}

function byTestId(id: string): HTMLElement {
  const element = root.querySelector<HTMLElement>(`[data-testid="${id}"]`);
  if (!element) throw new Error(`Missing data-testid="${id}"`);
  return element;
}

function button(id: string): HTMLButtonElement {
  const element = byTestId(id);
  if (!(element instanceof HTMLButtonElement)) throw new Error(`Not a button: ${id}`);
  return element;
}

beforeEach(() => {
  root = document.createElement('div');
  root.id = 'ui-root';
  document.body.appendChild(root);
  callbacks = makeCallbacks();
});

afterEach(() => {
  root.remove();
  vi.restoreAllMocks();
});

const REQUIRED_IDS = [
  'phase-label',
  'start-button',
  'pause-button',
  'resume-button',
  'restart-button',
  'fire-button',
  'fire-mode-toggle',
  'mode-touch',
  'mode-motion',
  'mode-hybrid',
  'enable-motion-button',
  'calibrate-button',
  'touch-sensitivity',
  'motion-sensitivity',
  'hybrid-sensitivity',
  'reduced-motion-toggle',
  'debug-toggle',
  'debug-overlay',
  'debug-fps',
  'debug-yaw',
  'debug-pitch',
  'debug-sensor-state',
  'debug-fire-intent',
  'debug-pointer-type',
  'debug-aiming',
  'debug-sensor-rate',
  'debug-samples',
  'notice',
  'portrait-overlay',
  'sensor-panel',
  'sensor-message',
  'fire-indicator',
  'content-summary',
] as const;

describe('createHud', () => {
  it('creates every frozen data-testid and marks interactive nodes as HUD surfaces', () => {
    const hud = createHud(root, callbacks);
    for (const id of REQUIRED_IDS) {
      expect(byTestId(id), id).toBeTruthy();
    }
    for (const id of [
      'start-button',
      'pause-button',
      'resume-button',
      'restart-button',
      'fire-button',
      'fire-mode-toggle',
      'mode-touch',
      'mode-motion',
      'mode-hybrid',
      'enable-motion-button',
      'calibrate-button',
      'touch-sensitivity',
      'motion-sensitivity',
      'hybrid-sensitivity',
      'reduced-motion-toggle',
      'debug-toggle',
    ]) {
      expect(byTestId(id).hasAttribute('data-hud'), id).toBe(true);
    }
    hud.dispose();
  });

  it('renders phase text and phase buttons per phase', () => {
    const hud = createHud(root, callbacks);

    hud.update(makeModel({ phase: 'idle' }));
    expect(byTestId('phase-label').textContent).toBe('Idle');
    expect(button('start-button').hidden).toBe(false);
    expect(button('start-button').disabled).toBe(false);
    for (const id of ['pause-button', 'resume-button', 'restart-button']) {
      expect(button(id).hidden, id).toBe(true);
    }

    hud.update(makeModel({ phase: 'running' }));
    expect(byTestId('phase-label').textContent).toBe('Running');
    expect(button('start-button').hidden).toBe(true);
    expect(button('pause-button').hidden).toBe(false);
    expect(button('pause-button').disabled).toBe(false);
    expect(button('resume-button').hidden).toBe(true);
    expect(button('restart-button').hidden).toBe(true);

    hud.update(makeModel({ phase: 'paused' }));
    expect(byTestId('phase-label').textContent).toBe('Paused');
    expect(button('pause-button').hidden).toBe(true);
    expect(button('resume-button').hidden).toBe(false);
    expect(button('restart-button').hidden).toBe(false);

    hud.update(makeModel({ phase: 'portrait' }));
    expect(byTestId('phase-label').textContent).toBe('Portrait');

    hud.dispose();
  });

  it('wires phase buttons, aim mode, and fire mode callbacks', () => {
    const hud = createHud(root, callbacks);

    hud.update(makeModel({ phase: 'idle' }));
    button('start-button').click();
    expect(callbacks.onStart).toHaveBeenCalledTimes(1);

    hud.update(makeModel({ phase: 'running' }));
    button('pause-button').click();
    expect(callbacks.onPause).toHaveBeenCalledTimes(1);

    hud.update(makeModel({ phase: 'paused' }));
    button('resume-button').click();
    button('restart-button').click();
    expect(callbacks.onResume).toHaveBeenCalledTimes(1);
    expect(callbacks.onRestart).toHaveBeenCalledTimes(1);

    hud.update(makeModel({ aimMode: 'motion' }));
    expect(byTestId('mode-motion').getAttribute('aria-pressed')).toBe('true');
    expect(byTestId('mode-touch').getAttribute('aria-pressed')).toBe('false');
    expect(byTestId('mode-hybrid').getAttribute('aria-pressed')).toBe('false');
    button('mode-touch').click();
    button('mode-hybrid').click();
    expect(callbacks.onAimModeChange).toHaveBeenNthCalledWith(1, 'touch');
    expect(callbacks.onAimModeChange).toHaveBeenNthCalledWith(2, 'hybrid');

    hud.update(makeModel({ fireMode: 'auto' }));
    expect(byTestId('fire-mode-toggle').textContent).toBe('FIRE: AUTO');
    button('fire-mode-toggle').click();
    expect(callbacks.onFireModeChange).toHaveBeenLastCalledWith('manual');

    hud.update(makeModel({ fireMode: 'manual' }));
    expect(byTestId('fire-mode-toggle').textContent).toBe('FIRE: MANUAL');
    button('fire-mode-toggle').click();
    expect(callbacks.onFireModeChange).toHaveBeenLastCalledWith('auto');

    hud.dispose();
  });

  it('shows the fire button only while running in manual fire mode', () => {
    const hud = createHud(root, callbacks);
    const cases = [
      { phase: 'idle', fireMode: 'manual', visible: false },
      { phase: 'running', fireMode: 'auto', visible: false },
      { phase: 'running', fireMode: 'manual', visible: true },
      { phase: 'paused', fireMode: 'manual', visible: false },
      { phase: 'portrait', fireMode: 'manual', visible: false },
    ] as const;

    for (const entry of cases) {
      hud.update(makeModel({ phase: entry.phase, fireMode: entry.fireMode }));
      expect(button('fire-button').hidden, `${entry.phase}/${entry.fireMode}`).toBe(!entry.visible);
      expect(button('fire-button').disabled, `${entry.phase}/${entry.fireMode}`).toBe(
        !entry.visible,
      );
    }
    expect(button('fire-button').tabIndex).toBe(-1);
    expect(button('fire-button').getAttribute('aria-label')).toBe('Fire weapon');

    hud.dispose();
  });

  it('toggles the fire indicator and notice from model state', () => {
    const hud = createHud(root, callbacks);

    hud.update(makeModel({ fireIntent: false, notice: null }));
    expect(byTestId('fire-indicator').hidden).toBe(true);
    expect(byTestId('notice').hidden).toBe(true);

    hud.update(makeModel({ fireIntent: true, notice: 'Sensor lost — touch aim active' }));
    expect(byTestId('fire-indicator').hidden).toBe(false);
    expect(byTestId('notice').hidden).toBe(false);
    expect(byTestId('notice').textContent).toBe('Sensor lost — touch aim active');

    hud.update(makeModel({ fireIntent: false, notice: '' }));
    expect(byTestId('fire-indicator').hidden).toBe(true);
    expect(byTestId('notice').hidden).toBe(true);

    hud.dispose();
  });

  it('gates the sensor panel, enable, and calibrate controls', () => {
    const hud = createHud(root, callbacks);

    hud.update(makeModel({ aimMode: 'touch' }));
    expect(byTestId('sensor-panel').hidden).toBe(true);

    hud.update(
      makeModel({
        aimMode: 'motion',
        sensor: { permission: 'unknown', state: 'off', message: 'Enable motion for tilt aim.' },
      }),
    );
    expect(byTestId('sensor-panel').hidden).toBe(false);
    expect(byTestId('sensor-message').textContent).toBe('Enable motion for tilt aim.');
    expect(button('enable-motion-button').hidden).toBe(false);
    expect(button('enable-motion-button').disabled).toBe(false);
    expect(button('calibrate-button').hidden).toBe(true);
    button('enable-motion-button').click();
    expect(callbacks.onEnableMotion).toHaveBeenCalledTimes(1);

    hud.update(
      makeModel({
        aimMode: 'motion',
        sensor: { permission: 'granted', state: 'waiting', calibrated: false },
      }),
    );
    expect(button('enable-motion-button').hidden).toBe(true);
    expect(button('calibrate-button').hidden).toBe(false);
    expect(button('calibrate-button').textContent).toBe('Calibrate');
    expect(button('calibrate-button').disabled).toBe(false);
    button('calibrate-button').click();
    expect(callbacks.onCalibrate).toHaveBeenCalledTimes(1);

    hud.update(
      makeModel({
        aimMode: 'hybrid',
        sensor: { permission: 'granted', state: 'active', calibrated: true },
      }),
    );
    expect(button('calibrate-button').hidden).toBe(true);
    expect(button('calibrate-button').disabled).toBe(true);

    hud.update(
      makeModel({
        aimMode: 'hybrid',
        sensor: { permission: 'granted', state: 'stale', calibrated: true },
      }),
    );
    expect(button('calibrate-button').textContent).toBe('Recalibrate');

    hud.update(
      makeModel({
        aimMode: 'motion',
        sensor: { permission: 'prompt', state: 'requesting' },
      }),
    );
    expect(button('enable-motion-button').disabled).toBe(true);
    expect(button('calibrate-button').disabled).toBe(true);

    hud.dispose();
  });

  it('shows the portrait overlay and blocks the HUD while in portrait', () => {
    const hud = createHud(root, callbacks);
    const main = root.querySelector<HTMLElement>('.hud-main');
    expect(main).not.toBeNull();

    hud.update(makeModel({ phase: 'portrait' }));
    const overlay = byTestId('portrait-overlay');
    expect(overlay.hidden).toBe(false);
    expect(overlay.textContent).toContain('Rotate device to landscape');
    expect(overlay.getAttribute('role')).toBe('alert');
    expect(main?.inert).toBe(true);

    hud.update(makeModel({ phase: 'running' }));
    expect(overlay.hidden).toBe(true);
    expect(main?.inert).toBe(false);

    hud.dispose();
  });

  it('toggles the debug overlay and writes stable debug values', () => {
    const hud = createHud(root, callbacks);

    hud.update(makeModel({ debugVisible: false }));
    expect(byTestId('debug-overlay').hidden).toBe(true);
    expect(byTestId('debug-toggle').getAttribute('aria-pressed')).toBe('false');
    button('debug-toggle').click();
    expect(callbacks.onDebugVisibleChange).toHaveBeenCalledWith(true);

    hud.update(
      makeModel({
        debugVisible: true,
        debug: {
          fps: 59.9,
          frameMsP50: 16.7,
          frameMsP95: 18.2,
          yawDeg: 12.34,
          pitchDeg: -4.56,
          sensorState: 'active',
          sensorPermission: 'granted',
          sensorSampleRateHz: 59.8,
          sensorValidSamples: 1200,
          fireIntent: true,
          pointerType: 'mouse',
          aiming: true,
          drawCalls: 29,
          triangles: 12345,
        },
      }),
    );
    expect(byTestId('debug-overlay').hidden).toBe(false);
    expect(byTestId('debug-fps').textContent).toContain('FPS 59.9');
    expect(byTestId('debug-yaw').textContent).toBe('Yaw 12.3°');
    expect(byTestId('debug-pitch').textContent).toBe('Pitch -4.6°');
    expect(byTestId('debug-sensor-state').textContent).toBe('Sensor active (granted)');
    expect(byTestId('debug-fire-intent').textContent).toBe('Fire intent: YES');
    expect(byTestId('debug-pointer-type').textContent).toBe('Pointer: mouse');
    expect(byTestId('debug-aiming').textContent).toBe('Aiming: yes');
    expect(byTestId('debug-sensor-rate').textContent).toBe('Samples: 59.8 Hz');
    expect(byTestId('debug-samples').textContent).toBe('Valid samples: 1.2k');

    button('debug-toggle').click();
    expect(callbacks.onDebugVisibleChange).toHaveBeenLastCalledWith(false);

    hud.update(makeModel({ debugVisible: false }));
    expect(byTestId('debug-overlay').hidden).toBe(true);

    hud.dispose();
  });

  it('emits sensitivity and reduced-motion changes and syncs sliders', () => {
    const hud = createHud(root, callbacks);
    hud.update(makeModel({ touchSensitivity: 1, motionSensitivity: 1, hybridSensitivity: 0.75 }));

    const touch = byTestId('touch-sensitivity') as HTMLInputElement;
    const motion = byTestId('motion-sensitivity') as HTMLInputElement;
    const hybrid = byTestId('hybrid-sensitivity') as HTMLInputElement;
    expect(touch.value).toBe('1');
    expect(motion.value).toBe('1');
    expect(hybrid.value).toBe('0.75');

    touch.value = '1.75';
    touch.dispatchEvent(new Event('input', { bubbles: true }));
    expect(callbacks.onSensitivityChange).toHaveBeenCalledWith('touch', 1.75);

    motion.value = '0.5';
    motion.dispatchEvent(new Event('input', { bubbles: true }));
    expect(callbacks.onSensitivityChange).toHaveBeenCalledWith('motion', 0.5);

    hybrid.value = '1.25';
    hybrid.dispatchEvent(new Event('input', { bubbles: true }));
    expect(callbacks.onSensitivityChange).toHaveBeenCalledWith('hybrid', 1.25);

    hud.update(makeModel({ touchSensitivity: 2, motionSensitivity: 1.5, hybridSensitivity: 0.5 }));
    expect(touch.value).toBe('2');
    expect(motion.value).toBe('1.5');
    expect(hybrid.value).toBe('0.5');

    touch.focus();
    hud.update(
      makeModel({ touchSensitivity: 0.5, motionSensitivity: 1.5, hybridSensitivity: 0.5 }),
    );
    expect(touch.value).toBe('2');
    touch.blur();
    hud.update(
      makeModel({ touchSensitivity: 0.5, motionSensitivity: 1.5, hybridSensitivity: 0.5 }),
    );
    expect(touch.value).toBe('0.5');

    const reduced = byTestId('reduced-motion-toggle') as HTMLInputElement;
    expect(reduced.checked).toBe(false);
    reduced.checked = true;
    reduced.dispatchEvent(new Event('change', { bubbles: true }));
    expect(callbacks.onReducedMotionChange).toHaveBeenCalledWith(true);

    hud.update(makeModel({ reducedMotion: true }));
    expect(root.classList.contains('reduced-motion')).toBe(true);
    expect(reduced.checked).toBe(true);

    hud.dispose();
  });

  it('renders content summary and version only when provided', () => {
    const hud = createHud(root, callbacks);
    hud.update(makeModel({ contentSummary: '', gameVersion: undefined }));
    expect(byTestId('content-summary').hidden).toBe(true);
    const version = root.querySelector<HTMLElement>('.tuning-version');
    expect(version?.hidden).toBe(true);

    hud.update(makeModel({ contentSummary: '24 targets · 10 waves', gameVersion: '0.1.0' }));
    expect(byTestId('content-summary').hidden).toBe(false);
    expect(byTestId('content-summary').textContent).toBe('24 targets · 10 waves');
    expect(version?.hidden).toBe(false);
    expect(version?.textContent).toBe('v0.1.0');

    hud.dispose();
  });

  it('disposes listeners and DOM idempotently and ignores updates afterwards', () => {
    const hud = createHud(root, callbacks);
    const start = button('start-button');
    hud.update(makeModel({ phase: 'idle' }));

    hud.dispose();
    expect(root.children.length).toBe(0);
    expect(root.classList.contains('hud-root')).toBe(false);
    expect(() => hud.update(makeModel({ phase: 'running' }))).not.toThrow();
    start.click();
    expect(callbacks.onStart).not.toHaveBeenCalled();
    expect(() => hud.dispose()).not.toThrow();
  });
});
