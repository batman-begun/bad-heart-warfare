import { describe, expect, it } from 'vitest';
import type { SensorStatus, SensorTuning } from '../../src/controls/types';
import {
  createControlController,
  sensorFallbackMessage,
  type ControlControllerOptions,
} from '../../src/controls/controller';
import type {
  DisarmReason,
  PointerController,
  PointerControllerOptions,
  PointerDebug,
} from '../../src/controls/pointer';
import type { SensorController, SensorControllerOptions } from '../../src/controls/sensor';
import type {
  CalibrationResult,
  SensorFrame,
  SensorPermission,
  SensorState,
} from '../../src/controls/types';

class FakePointer implements PointerController {
  aimDelta = { yawDeltaDeg: 0, pitchDeltaDeg: 0 };
  contact = false;
  manual = false;
  pointerType = 'none';
  resetCalls = 0;
  disposeCalls = 0;
  consumeCalls = 0;

  consumeAimDelta(): { yawDeltaDeg: number; pitchDeltaDeg: number } {
    this.consumeCalls += 1;
    const delta = this.aimDelta;
    this.aimDelta = { yawDeltaDeg: 0, pitchDeltaDeg: 0 };
    return delta;
  }
  isAimContact(): boolean {
    return this.contact;
  }
  isManualFireHeld(): boolean {
    return this.manual;
  }
  getDebug(): PointerDebug {
    return {
      pointerType: this.pointerType,
      aiming: this.contact,
      manualFireHeld: this.manual,
      aimPointerId: this.contact ? 1 : null,
      firePointerId: this.manual ? 2 : null,
    };
  }
  reset(): void {
    this.resetCalls += 1;
    this.contact = false;
    this.manual = false;
    this.aimDelta = { yawDeltaDeg: 0, pitchDeltaDeg: 0 };
  }
  dispose(): void {
    this.disposeCalls += 1;
  }
}

function inactiveFrame(): SensorFrame {
  return {
    active: false,
    rollDeg: 0,
    pitchDeg: 0,
    motionYawRateDegS: 0,
    motionPitchRateDegS: 0,
    hybridYawDeltaDeg: 0,
    hybridPitchDeltaDeg: 0,
  };
}

function baseStatus(): SensorStatus {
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

class FakeSensor implements SensorController {
  frame: SensorFrame = inactiveFrame();
  status: SensorStatus = baseStatus();
  nextPermission: SensorPermission = 'granted';
  calibrationResult: CalibrationResult = { ok: true };
  enableCalls = 0;
  suspendCalls = 0;
  calibrateCalls = 0;
  disposeCalls = 0;
  modeCalls: Array<'motion' | 'hybrid'> = [];
  tuning: SensorTuning = { motionSensitivity: 1, hybridSensitivity: 0.75 };
  lastDt: number | null = null;
  private readonly fallback: (reason: string) => void;

  constructor(options: SensorControllerOptions) {
    this.fallback = options.onFallback ?? (() => {});
  }

  async enable(): Promise<SensorPermission> {
    this.enableCalls += 1;
    const state: SensorState =
      this.nextPermission === 'granted'
        ? 'waiting'
        : this.nextPermission === 'denied'
          ? 'denied'
          : this.nextPermission === 'unsupported'
            ? 'unsupported'
            : 'off';
    this.status = {
      ...this.status,
      permission: this.nextPermission,
      state,
    };
    return this.nextPermission;
  }
  suspend(): void {
    this.suspendCalls += 1;
    this.status = { ...this.status, state: 'off', calibrated: false };
    this.frame = inactiveFrame();
  }
  async calibrate(): Promise<CalibrationResult> {
    this.calibrateCalls += 1;
    return this.calibrationResult;
  }
  update(dtS: number): SensorFrame {
    this.lastDt = dtS;
    return { ...this.frame };
  }
  setMode(mode: 'motion' | 'hybrid'): void {
    this.modeCalls.push(mode);
  }
  setTuning(partial: Partial<SensorTuning>): void {
    this.tuning = { ...this.tuning, ...partial };
  }
  getStatus(): SensorStatus {
    return { ...this.status };
  }
  dispose(): void {
    this.disposeCalls += 1;
  }
  emitFallback(reason: string): void {
    this.fallback(reason);
  }
}

interface Harness {
  controller: ReturnType<typeof createControlController>;
  pointer: FakePointer;
  sensor: FakeSensor;
  fallbacks: string[];
  disarm: DisarmReason[];
}

function setup(overrides: Partial<ControlControllerOptions> = {}): Harness {
  let pointer!: FakePointer;
  let sensor!: FakeSensor;
  const fallbacks: string[] = [];
  const disarm: DisarmReason[] = [];
  const controller = createControlController({
    surface: document.createElement('canvas'),
    fireButton: document.createElement('button'),
    aimMode: 'touch',
    fireMode: 'auto',
    touchSensitivity: 1,
    motionSensitivity: 1,
    hybridSensitivity: 0.75,
    win: window,
    createPointer: (_options: PointerControllerOptions): PointerController => {
      pointer = new FakePointer();
      return pointer;
    },
    createSensor: (options: SensorControllerOptions): SensorController => {
      sensor = new FakeSensor(options);
      return sensor;
    },
    onSensorFallback: (reason) => fallbacks.push(reason),
    onDisarmRequest: (reason) => disarm.push(reason),
    ...overrides,
  });
  return { controller, pointer, sensor, fallbacks, disarm };
}

function tick(controller: ReturnType<typeof createControlController>, steps = 1): void {
  for (let i = 0; i < steps; i += 1) controller.update(1 / 60);
}

describe('control controller: phase + touch gating', () => {
  it('does not aim or fire while inactive', () => {
    const { controller, pointer } = setup();
    pointer.contact = true;
    pointer.aimDelta = { yawDeltaDeg: 20, pitchDeltaDeg: 10 };
    tick(controller);
    const snap = controller.getSnapshot();
    expect(snap.yawDeg).toBe(0);
    expect(snap.pitchDeg).toBe(0);
    expect(snap.aiming).toBe(false);
    expect(snap.fireIntent).toBe(false);
  });

  it('touch auto fires only while contact + running + valid reticle', () => {
    let reticleValid = true;
    const { controller, pointer } = setup({ isReticleValid: () => reticleValid });
    controller.setActive(true);
    pointer.contact = true;
    pointer.aimDelta = { yawDeltaDeg: 10, pitchDeltaDeg: -5 };
    tick(controller);
    let snap = controller.getSnapshot();
    expect(snap.yawDeg).toBeCloseTo(10, 6);
    expect(snap.pitchDeg).toBeCloseTo(-5, 6);
    expect(snap.aiming).toBe(true);
    expect(snap.fireIntent).toBe(true);

    reticleValid = false;
    tick(controller);
    snap = controller.getSnapshot();
    expect(snap.aiming).toBe(true);
    expect(snap.fireIntent).toBe(false);

    reticleValid = true;
    pointer.contact = false;
    tick(controller);
    snap = controller.getSnapshot();
    expect(snap.aiming).toBe(false);
    expect(snap.fireIntent).toBe(false);
  });

  it('clamps consumed aim delta to ±45 degrees per frame', () => {
    const { controller, pointer } = setup();
    controller.setActive(true);
    pointer.aimDelta = { yawDeltaDeg: 120, pitchDeltaDeg: -90 };
    tick(controller);
    const snap = controller.getSnapshot();
    expect(snap.yawDeg).toBeCloseTo(45, 6);
    expect(snap.pitchDeg).toBeCloseTo(-45, 6);
    tick(controller);
    expect(controller.getSnapshot().yawDeg).toBeCloseTo(45, 6);
  });

  it('wraps yaw and clamps pitch across the arena limits', () => {
    const { controller, pointer } = setup();
    controller.setActive(true);
    pointer.aimDelta = { yawDeltaDeg: -10, pitchDeltaDeg: -90 };
    tick(controller);
    let snap = controller.getSnapshot();
    expect(snap.yawDeg).toBeCloseTo(350, 6);
    expect(snap.pitchDeg).toBeCloseTo(-45, 6);
    pointer.aimDelta = { yawDeltaDeg: -10, pitchDeltaDeg: -90 };
    tick(controller);
    snap = controller.getSnapshot();
    expect(snap.yawDeg).toBeCloseTo(340, 6);
    expect(snap.pitchDeg).toBeCloseTo(-80, 6);
  });
});

describe('control controller: manual fire', () => {
  it('never fires implicitly in manual mode and fires on manual hold/keyboard', () => {
    const { controller, pointer } = setup();
    controller.setFireMode('manual');
    controller.setActive(true);

    pointer.contact = true;
    tick(controller);
    expect(controller.getSnapshot().fireIntent).toBe(false);

    controller.setKeyboardFire(true);
    tick(controller);
    expect(controller.getSnapshot().fireIntent).toBe(true);
    controller.setKeyboardFire(false);

    pointer.manual = true;
    tick(controller);
    expect(controller.getSnapshot().fireIntent).toBe(true);
    pointer.manual = false;
    tick(controller);
    expect(controller.getSnapshot().fireIntent).toBe(false);
  });

  it('clears manual/keyboard firing on pause and does not ghost-fire on resume', () => {
    const { controller, pointer } = setup();
    controller.setFireMode('manual');
    controller.setActive(true);
    controller.setKeyboardFire(true);
    pointer.manual = true;
    tick(controller);
    expect(controller.getSnapshot().fireIntent).toBe(true);

    controller.setActive(false);
    tick(controller);
    expect(controller.getSnapshot().fireIntent).toBe(false);
    expect(pointer.resetCalls).toBeGreaterThan(0);
    expect(controller.getSnapshot().manualFireHeld).toBe(false);

    controller.setActive(true);
    tick(controller);
    expect(controller.getSnapshot().fireIntent).toBe(false);
    expect(controller.getSnapshot().manualFireHeld).toBe(false);
  });

  it('switching to Auto clears held keyboard fire and ignores movement keys', () => {
    const { controller, pointer } = setup();
    controller.setFireMode('manual');
    controller.setActive(true);
    controller.setKeyboardFire(true);
    tick(controller);
    expect(controller.getSnapshot().fireIntent).toBe(true);

    controller.setFireMode('auto');
    tick(controller);
    expect(controller.getSnapshot().fireIntent).toBe(false);

    controller.setKeyboardFire(true);
    tick(controller);
    expect(controller.getSnapshot().fireIntent).toBe(false);

    pointer.contact = true;
    tick(controller);
    expect(controller.getSnapshot().fireIntent).toBe(true);
  });
});

describe('control controller: motion + hybrid sensor gating', () => {
  it('motion mode ignores touch drag and integrates smoothed sensor rates only when active', () => {
    const { controller, pointer, sensor } = setup();
    controller.setAimMode('motion');
    expect(sensor.modeCalls).toContain('motion');
    controller.setActive(true);

    pointer.contact = true;
    pointer.aimDelta = { yawDeltaDeg: 30, pitchDeltaDeg: 30 };
    sensor.frame = {
      ...inactiveFrame(),
      active: false,
    };
    controller.update(0.05);
    expect(controller.getSnapshot().yawDeg).toBe(0);
    expect(controller.getSnapshot().fireIntent).toBe(false);
    expect(controller.getSnapshot().aiming).toBe(false);

    sensor.frame = {
      ...inactiveFrame(),
      active: true,
      motionYawRateDegS: 120,
      motionPitchRateDegS: -60,
    };
    controller.update(0.05);
    const snap = controller.getSnapshot();
    expect(snap.yawDeg).toBeCloseTo(6, 6);
    expect(snap.pitchDeg).toBeCloseTo(-3, 6);
    expect(snap.aiming).toBe(true);
    expect(snap.fireIntent).toBe(true);
  });

  it('clamps dt and applies per-frame delta cap in motion mode', () => {
    const { controller, sensor } = setup();
    controller.setAimMode('motion');
    controller.setActive(true);
    sensor.frame = {
      ...inactiveFrame(),
      active: true,
      motionYawRateDegS: 240,
      motionPitchRateDegS: 150,
    };
    controller.update(10);
    expect(sensor.lastDt).toBe(0.05);
    const snap = controller.getSnapshot();
    expect(snap.yawDeg).toBeCloseTo(12, 6);
    expect(snap.pitchDeg).toBeCloseTo(7.5, 6);
  });

  it('hybrid combines coarse touch and fine sensor delta, falling back to touch semantics when inactive', () => {
    const { controller, pointer, sensor } = setup();
    controller.setAimMode('hybrid');
    controller.setActive(true);

    // Sensor not yet enabled: coarse touch works, auto uses touch contact semantics.
    pointer.contact = true;
    pointer.aimDelta = { yawDeltaDeg: 5, pitchDeltaDeg: 1 };
    controller.update(0.05);
    let snap = controller.getSnapshot();
    expect(snap.yawDeg).toBeCloseTo(5, 6);
    expect(snap.pitchDeg).toBeCloseTo(1, 6);
    expect(snap.aiming).toBe(true);
    expect(snap.fireIntent).toBe(true);

    pointer.contact = false;
    tick(controller);
    expect(controller.getSnapshot().fireIntent).toBe(false);

    // Sensor active: sensor auto fires without contact and adds fine delta.
    sensor.frame = {
      ...inactiveFrame(),
      active: true,
      hybridYawDeltaDeg: 3,
      hybridPitchDeltaDeg: 2,
    };
    controller.update(0.05);
    snap = controller.getSnapshot();
    expect(snap.yawDeg).toBeCloseTo(8, 6);
    expect(snap.pitchDeg).toBeCloseTo(3, 6);
    expect(snap.aiming).toBe(true);
    expect(snap.fireIntent).toBe(true);
  });

  it('hybrid suppresses auto fire while sensor state is stale, even with touch contact', () => {
    const { controller, pointer, sensor } = setup();
    controller.setAimMode('hybrid');
    controller.setActive(true);
    sensor.status = {
      ...baseStatus(),
      permission: 'granted',
      state: 'stale',
      calibrated: false,
    };
    pointer.contact = true;
    pointer.aimDelta = { yawDeltaDeg: 4, pitchDeltaDeg: 0 };
    tick(controller);
    const snap = controller.getSnapshot();
    expect(snap.yawDeg).toBeCloseTo(4, 6);
    expect(snap.aiming).toBe(true);
    expect(snap.fireIntent).toBe(false);
  });

  it('clamps combined hybrid delta to ±45 per frame', () => {
    const { controller, pointer, sensor } = setup();
    controller.setAimMode('hybrid');
    controller.setActive(true);
    pointer.contact = true;
    pointer.aimDelta = { yawDeltaDeg: 45, pitchDeltaDeg: 0 };
    sensor.frame = {
      ...inactiveFrame(),
      active: true,
      hybridYawDeltaDeg: 100,
      hybridPitchDeltaDeg: 0,
    };
    controller.update(0.05);
    expect(controller.getSnapshot().yawDeg).toBeCloseTo(45, 6);
  });

  it('queues adapter fallback, switches to Touch once, clears held input, and notifies the host', () => {
    const { controller, pointer, sensor, fallbacks } = setup();
    controller.setAimMode('motion');
    controller.setActive(true);
    sensor.frame = { ...inactiveFrame(), active: true, motionYawRateDegS: 60 };
    tick(controller);
    expect(controller.getSnapshot().yawDeg).toBeGreaterThan(0);

    // A held canvas pointer during Motion must not turn into instant Touch Auto fire.
    pointer.contact = true;
    pointer.manual = true;
    const resetsBeforeFallback = pointer.resetCalls;
    sensor.emitFallback('signal-lost');
    // Not applied until the next controller step (avoids re-entrant suspend in adapter callback).
    expect(fallbacks).toEqual([]);
    controller.update(0);
    let snap = controller.getSnapshot();
    expect(snap.aimMode).toBe('touch');
    expect(snap.aiming).toBe(false);
    expect(snap.fireIntent).toBe(false);
    expect(snap.pointer.aimingContact).toBe(false);
    expect(snap.pointer.manualFireHeld).toBe(false);
    expect(pointer.resetCalls).toBeGreaterThan(resetsBeforeFallback);
    expect(sensor.suspendCalls).toBeGreaterThan(0);
    expect(fallbacks).toEqual(['signal-lost']);

    // A fresh touch aim after fallback works normally.
    pointer.contact = true;
    pointer.aimDelta = { yawDeltaDeg: 2, pitchDeltaDeg: 0 };
    tick(controller);
    snap = controller.getSnapshot();
    expect(snap.yawDeg).toBeGreaterThan(0);
    expect(snap.aiming).toBe(true);
    expect(snap.fireIntent).toBe(true);
    expect(fallbacks).toEqual(['signal-lost']);
  });

  it('enableMotion falls back to Touch on denied/unsupported, clearing held input, and keeps mode on granted', async () => {
    const denied = setup();
    denied.controller.setAimMode('hybrid');
    denied.sensor.nextPermission = 'denied';
    denied.pointer.contact = true;
    denied.pointer.manual = true;
    const deniedResets = denied.pointer.resetCalls;
    await expect(denied.controller.enableMotion()).resolves.toBe('denied');
    let snap = denied.controller.getSnapshot();
    expect(snap.aimMode).toBe('touch');
    expect(snap.aiming).toBe(false);
    expect(snap.fireIntent).toBe(false);
    expect(denied.pointer.resetCalls).toBeGreaterThan(deniedResets);
    expect(denied.pointer.manual).toBe(false);
    tick(denied.controller);
    expect(denied.controller.getSnapshot().fireIntent).toBe(false);
    expect(denied.fallbacks).toEqual(['permission-denied']);
    expect(denied.sensor.suspendCalls).toBeGreaterThan(0);

    const unsupported = setup();
    unsupported.controller.setAimMode('motion');
    unsupported.sensor.nextPermission = 'unsupported';
    unsupported.pointer.contact = true;
    unsupported.pointer.manual = true;
    await expect(unsupported.controller.enableMotion()).resolves.toBe('unsupported');
    snap = unsupported.controller.getSnapshot();
    expect(snap.aimMode).toBe('touch');
    expect(snap.fireIntent).toBe(false);
    expect(unsupported.pointer.manual).toBe(false);
    expect(unsupported.fallbacks).toEqual(['unsupported']);

    const granted = setup();
    granted.controller.setAimMode('motion');
    granted.sensor.nextPermission = 'granted';
    await expect(granted.controller.enableMotion()).resolves.toBe('granted');
    expect(granted.controller.getSnapshot().aimMode).toBe('motion');
    expect(granted.fallbacks).toEqual([]);
    expect(granted.sensor.enableCalls).toBe(1);

    const touch = setup();
    await expect(touch.controller.enableMotion()).resolves.toBe('unsupported');
    expect(touch.sensor.enableCalls).toBe(0);
  });

  it('calibrateMotion delegates only in non-touch modes', async () => {
    const { controller, sensor } = setup();
    await expect(controller.calibrateMotion()).resolves.toEqual({
      ok: false,
      reason: 'not_enabled',
    });
    expect(sensor.calibrateCalls).toBe(0);

    controller.setAimMode('motion');
    sensor.calibrationResult = { ok: true, spreadDeg: 1.2 };
    await expect(controller.calibrateMotion()).resolves.toEqual({ ok: true, spreadDeg: 1.2 });
    expect(sensor.calibrateCalls).toBe(1);
  });
});

describe('control controller: lifecycle, tunings, disposal', () => {
  it('switching to Touch suspends the sensor; switching to Motion registers motion mode', () => {
    const { controller, sensor } = setup();
    controller.setAimMode('hybrid');
    expect(sensor.modeCalls).toContain('hybrid');
    const suspendsBefore = sensor.suspendCalls;
    controller.setAimMode('touch');
    expect(sensor.suspendCalls).toBe(suspendsBefore + 1);
  });

  it('pausing suspends the sensor even with no pointer held; resuming does not re-enable it', () => {
    const { controller, sensor } = setup();
    controller.setActive(true);
    const suspends = sensor.suspendCalls;
    controller.setActive(false);
    expect(sensor.suspendCalls).toBe(suspends + 1);
    controller.setActive(true);
    expect(sensor.suspendCalls).toBe(suspends + 1);
    expect(sensor.enableCalls).toBe(0);
  });

  it('switching aim mode clears held pointer roles so old contact cannot fire', () => {
    const { controller, pointer } = setup();
    controller.setActive(true);
    pointer.contact = true;
    pointer.aimDelta = { yawDeltaDeg: 5, pitchDeltaDeg: 0 };
    tick(controller);
    expect(controller.getSnapshot().fireIntent).toBe(true);
    const resets = pointer.resetCalls;
    controller.setAimMode('hybrid');
    expect(pointer.resetCalls).toBeGreaterThan(resets);
    expect(controller.getSnapshot().aiming).toBe(false);
    expect(controller.getSnapshot().fireIntent).toBe(false);
    controller.setAimMode('motion');
    controller.setAimMode('touch');
    tick(controller);
    expect(controller.getSnapshot().fireIntent).toBe(false);
  });

  it('resetAim zeroes aim and fire state and clears held keyboard/pointer input', () => {
    const { controller, pointer } = setup();
    controller.setFireMode('manual');
    controller.setActive(true);
    pointer.aimDelta = { yawDeltaDeg: 20, pitchDeltaDeg: 10 };
    controller.setKeyboardFire(true);
    tick(controller);
    expect(controller.getSnapshot().fireIntent).toBe(true);
    pointer.contact = true;
    pointer.manual = true;
    controller.resetAim();
    let snap = controller.getSnapshot();
    expect(snap.yawDeg).toBe(0);
    expect(snap.pitchDeg).toBe(0);
    expect(snap.fireIntent).toBe(false);
    expect(snap.aiming).toBe(false);
    expect(pointer.contact).toBe(false);
    expect(pointer.manual).toBe(false);
    tick(controller);
    snap = controller.getSnapshot();
    expect(snap.fireIntent).toBe(false);
    expect(snap.aiming).toBe(false);
  });

  it('clamps sensitivity setters and forwards tuning to the sensor', () => {
    const { controller, sensor } = setup();
    controller.setTouchSensitivity(99);
    controller.setMotionSensitivity(0.01);
    controller.setHybridSensitivity(9);
    const snap = controller.getSnapshot();
    expect(snap.touchSensitivity).toBe(2.5);
    expect(snap.motionSensitivity).toBe(0.4);
    expect(snap.hybridSensitivity).toBe(1.5);
    expect(sensor.tuning).toEqual({ motionSensitivity: 0.4, hybridSensitivity: 1.5 });

    controller.setTouchSensitivity(Number.NaN);
    controller.setMotionSensitivity(Number.POSITIVE_INFINITY);
    controller.setHybridSensitivity(Number.NaN);
    const again = controller.getSnapshot();
    expect(again.touchSensitivity).toBe(1);
    expect(again.motionSensitivity).toBe(0.4);
    expect(again.hybridSensitivity).toBe(1.5);
  });

  it('maps snapshot pointer debug and exposes live sensor status', () => {
    const { controller, pointer, sensor } = setup();
    pointer.pointerType = 'touch';
    pointer.contact = true;
    sensor.status = { ...baseStatus(), permission: 'granted', state: 'waiting', calibrated: false };
    const snap = controller.getSnapshot();
    expect(snap.pointer).toEqual({
      pointerType: 'touch',
      aimingContact: true,
      manualFireHeld: false,
      aimPointerId: 1,
      firePointerId: null,
    });
    expect(snap.sensorStatus.state).toBe('waiting');
  });

  it('disposes both adapters and formats fallback labels', () => {
    const { controller, pointer, sensor } = setup();
    controller.dispose();
    expect(pointer.disposeCalls).toBe(1);
    expect(sensor.disposeCalls).toBe(1);
    expect(sensorFallbackMessage('permission-denied')).toBe('Motion permission denied');
    expect(sensorFallbackMessage('something-else')).toBe('Motion unavailable');
  });

  it('registers the sensor mode/tuning at construction from initial settings', () => {
    const { sensor } = setup({ aimMode: 'hybrid' });
    expect(sensor.modeCalls).toEqual(['hybrid']);
    expect(sensor.tuning).toEqual({ motionSensitivity: 1, hybridSensitivity: 0.75 });
  });
});
