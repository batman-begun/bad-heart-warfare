import { describe, expect, it, vi } from 'vitest';
import type { CalibrationResult } from '../../src/controls/types';
import {
  CALIBRATION_DURATION_MS,
  CALIBRATION_MIN_SAMPLES,
  createSensorController,
} from '../../src/controls/sensor';
import type { SensorController, SensorControllerOptions } from '../../src/controls/sensor';

interface TimerTask {
  at: number;
  fn: () => void;
}

class FakeClock {
  now = 0;
  private nextId = 1;
  private tasks = new Map<number, TimerTask>();

  setTimeout = (fn: () => void, ms: number): number => {
    const id = this.nextId;
    this.nextId += 1;
    this.tasks.set(id, { at: this.now + Math.max(0, ms), fn });
    return id;
  };

  clearTimeout = (id: number): void => {
    this.tasks.delete(id);
  };

  pendingCount(): number {
    return this.tasks.size;
  }

  advance(ms: number): void {
    const target = this.now + Math.max(0, ms);
    for (;;) {
      let dueId: number | null = null;
      let dueTask: TimerTask | null = null;
      for (const [id, task] of this.tasks) {
        if (task.at <= target && (dueTask === null || task.at < dueTask.at)) {
          dueId = id;
          dueTask = task;
        }
      }
      if (dueId === null || dueTask === null) break;
      this.tasks.delete(dueId);
      this.now = Math.max(this.now, dueTask.at);
      dueTask.fn();
    }
    this.now = target;
  }
}

type Handler = (event: unknown) => void;

class FakeWindow {
  isSecureContext = true;
  DeviceOrientationEvent: unknown = createOrientationCtor();
  screen = { orientation: { angle: 0 } };
  orientation = 0;
  private listeners = new Map<string, Set<Handler>>();

  addEventListener(type: string, handler: Handler): void {
    let handlers = this.listeners.get(type);
    if (!handlers) {
      handlers = new Set<Handler>();
      this.listeners.set(type, handlers);
    }
    handlers.add(handler);
  }

  removeEventListener(type: string, handler: Handler): void {
    this.listeners.get(type)?.delete(handler);
  }

  emit(type: string, props: Record<string, unknown>): void {
    const handlers = this.listeners.get(type);
    if (!handlers) return;
    for (const handler of [...handlers]) handler({ type, ...props });
  }

  listenerCount(type: string): number {
    return this.listeners.get(type)?.size ?? 0;
  }
}

type PermissionFn = () => Promise<string>;

function createOrientationCtor(requestPermission?: PermissionFn): unknown {
  const ctor = function DeviceOrientationEvent(): void {};
  if (requestPermission) {
    (ctor as unknown as { requestPermission: PermissionFn }).requestPermission = requestPermission;
  }
  return ctor;
}

interface Harness {
  clock: FakeClock;
  win: FakeWindow;
  controller: SensorController;
  onFallback: ReturnType<typeof vi.fn>;
}

function createHarness(overrides: Partial<SensorControllerOptions> = {}): Harness {
  const clock = new FakeClock();
  const win = new FakeWindow();
  const onFallback = vi.fn();
  const controller = createSensorController({
    win: win as unknown as Window,
    now: () => clock.now,
    setTimeoutFn: clock.setTimeout,
    clearTimeoutFn: clock.clearTimeout,
    onFallback,
    ...overrides,
  });
  return { clock, win, controller, onFallback };
}

function emitOrientation(
  win: FakeWindow,
  alpha: number | null,
  beta: number | null,
  gamma: number | null,
): void {
  win.emit('deviceorientation', { alpha, beta, gamma });
}

async function calibrateStable(harness: Harness, count = 6): Promise<CalibrationResult> {
  const promise = harness.controller.calibrate();
  for (let i = 0; i < count; i += 1) {
    emitOrientation(harness.win, 0, 0, 0);
    harness.clock.advance(50);
  }
  harness.clock.advance(100);
  return promise;
}

describe('createSensorController capability and permission flow', () => {
  it('rejects an insecure context without registering listeners', async () => {
    const { win, controller } = createHarness();
    win.isSecureContext = false;
    await expect(controller.enable()).resolves.toBe('unsupported');
    expect(win.listenerCount('deviceorientation')).toBe(0);
    expect(controller.getStatus()).toMatchObject({
      permission: 'unsupported',
      state: 'unsupported',
      calibrated: false,
      message: 'Motion needs a secure (HTTPS) page.',
    });
  });

  it('rejects a missing or invalid DeviceOrientationEvent constructor', async () => {
    for (const value of [undefined, 42, null, 'ctor']) {
      const { win, controller } = createHarness();
      win.DeviceOrientationEvent = value;
      await expect(controller.enable()).resolves.toBe('unsupported');
      expect(win.listenerCount('deviceorientation')).toBe(0);
      expect(controller.getStatus().message).toBe(
        'Motion sensing is not available in this browser.',
      );
    }
  });

  it('calls requestPermission synchronously from enable and binds the constructor as this', async () => {
    const { win, controller } = createHarness();
    const seenThis = new WeakSet<object>();
    const requestPermission = vi.fn(function (this: unknown): Promise<string> {
      if (typeof this === 'function' || (typeof this === 'object' && this !== null))
        seenThis.add(this);
      return Promise.resolve('granted');
    });
    const ctor = createOrientationCtor(requestPermission);
    win.DeviceOrientationEvent = ctor;

    const pending = controller.enable();
    expect(requestPermission).toHaveBeenCalledTimes(1);
    expect(seenThis.has(ctor as object)).toBe(true);
    expect(controller.getStatus().state).toBe('requesting');
    await expect(pending).resolves.toBe('granted');
    expect(win.listenerCount('deviceorientation')).toBe(1);
    expect(controller.getStatus()).toMatchObject({
      permission: 'granted',
      state: 'waiting',
      message: 'Hold comfortably, then tap Calibrate.',
    });
  });

  it('does not duplicate requestPermission or listeners while requesting/active', async () => {
    const { win, controller } = createHarness();
    const requestPermission = vi.fn(() => Promise.resolve('granted'));
    win.DeviceOrientationEvent = createOrientationCtor(requestPermission);

    const first = controller.enable();
    const second = controller.enable();
    expect(requestPermission).toHaveBeenCalledTimes(1);
    await expect(Promise.all([first, second])).resolves.toEqual(['granted', 'granted']);
    await expect(controller.enable()).resolves.toBe('granted');
    expect(requestPermission).toHaveBeenCalledTimes(1);
    expect(win.listenerCount('deviceorientation')).toBe(1);
  });

  it('handles denied and rejected permission without registering listeners', async () => {
    const denied = createHarness();
    const deniedFn = vi.fn(() => Promise.resolve('denied'));
    denied.win.DeviceOrientationEvent = createOrientationCtor(deniedFn);
    await expect(denied.controller.enable()).resolves.toBe('denied');
    expect(denied.win.listenerCount('deviceorientation')).toBe(0);
    expect(denied.controller.getStatus()).toMatchObject({
      permission: 'denied',
      state: 'denied',
      message: 'Motion permission denied.',
    });

    const rejected = createHarness();
    const rejectedFn = vi.fn(() => Promise.reject(new Error('denied by OS')));
    rejected.win.DeviceOrientationEvent = createOrientationCtor(rejectedFn);
    await expect(rejected.controller.enable()).resolves.toBe('denied');
    expect(rejected.win.listenerCount('deviceorientation')).toBe(0);
    expect(rejected.controller.getStatus().state).toBe('denied');
  });

  it('retries requestPermission after a denial on explicit enable', async () => {
    const { win, controller } = createHarness();
    const requestPermission = vi
      .fn<PermissionFn>()
      .mockResolvedValueOnce('denied')
      .mockResolvedValueOnce('granted');
    win.DeviceOrientationEvent = createOrientationCtor(requestPermission);
    await expect(controller.enable()).resolves.toBe('denied');
    await expect(controller.enable()).resolves.toBe('granted');
    expect(requestPermission).toHaveBeenCalledTimes(2);
    expect(win.listenerCount('deviceorientation')).toBe(1);
  });

  it('grants Android-style events without a requestPermission function', async () => {
    const { win, controller } = createHarness();
    win.DeviceOrientationEvent = createOrientationCtor();
    await expect(controller.enable()).resolves.toBe('granted');
    expect(win.listenerCount('deviceorientation')).toBe(1);
    expect(controller.getStatus().state).toBe('waiting');
  });

  it('never requests DeviceMotionEvent or registers a devicemotion listener', async () => {
    const { win, controller } = createHarness();
    const motionPermission = vi.fn(() => Promise.resolve('granted'));
    (win as unknown as { DeviceMotionEvent: unknown }).DeviceMotionEvent =
      createOrientationCtor(motionPermission);
    await expect(controller.enable()).resolves.toBe('granted');
    expect(motionPermission).not.toHaveBeenCalled();
    expect(win.listenerCount('devicemotion')).toBe(0);
  });

  it('re-registers after suspend without prompting again when permission was granted', async () => {
    const { win, controller } = createHarness();
    const requestPermission = vi.fn(() => Promise.resolve('granted'));
    win.DeviceOrientationEvent = createOrientationCtor(requestPermission);
    await controller.enable();
    controller.suspend();
    expect(win.listenerCount('deviceorientation')).toBe(0);
    await expect(controller.enable()).resolves.toBe('granted');
    expect(requestPermission).toHaveBeenCalledTimes(1);
    expect(win.listenerCount('deviceorientation')).toBe(1);
    expect(controller.getStatus().state).toBe('waiting');
  });

  it('re-registers after a no-sample fallback without prompting again', async () => {
    const { clock, win, controller, onFallback } = createHarness();
    const requestPermission = vi.fn(() => Promise.resolve('granted'));
    win.DeviceOrientationEvent = createOrientationCtor(requestPermission);
    await controller.enable();
    clock.advance(2000);
    expect(controller.getStatus().state).toBe('stale');
    expect(win.listenerCount('deviceorientation')).toBe(0);
    expect(onFallback).toHaveBeenCalledTimes(1);
    await expect(controller.enable()).resolves.toBe('granted');
    expect(requestPermission).toHaveBeenCalledTimes(1);
    expect(win.listenerCount('deviceorientation')).toBe(1);
    expect(controller.getStatus()).toMatchObject({
      state: 'waiting',
      validSamples: 0,
      calibrated: false,
    });
  });

  it('does not register listeners if suspended while permission is pending', async () => {
    const { win, controller } = createHarness();
    let settle: (value: string) => void = () => {};
    const requestPermission = vi.fn<PermissionFn>(
      () =>
        new Promise<string>((resolve) => {
          settle = resolve;
        }),
    );
    win.DeviceOrientationEvent = createOrientationCtor(requestPermission);
    const pending = controller.enable();
    expect(controller.getStatus().state).toBe('requesting');
    controller.suspend();
    settle('granted');
    await expect(pending).resolves.toBe('unknown');
    expect(win.listenerCount('deviceorientation')).toBe(0);
    expect(controller.getStatus()).toMatchObject({ state: 'off', permission: 'unknown' });
  });
});

describe('sensor samples, rate and age', () => {
  it('ignores invalid events and reports valid sample count, rate and age', async () => {
    const { clock, win, controller } = createHarness();
    await controller.enable();
    expect(controller.getStatus()).toMatchObject({
      validSamples: 0,
      sampleRateHz: 0,
      lastSampleAgeMs: null,
    });

    emitOrientation(win, null, 0, 0);
    emitOrientation(win, 0, Number.NaN, 0);
    emitOrientation(win, 0, 0, Number.POSITIVE_INFINITY);
    emitOrientation(win, 0, 0, undefined as unknown as null);
    expect(controller.getStatus().validSamples).toBe(0);

    emitOrientation(win, 0, 0, 0);
    clock.advance(100);
    emitOrientation(win, 0, 0, 0);
    clock.advance(100);
    emitOrientation(win, 0, 0, 0);
    clock.advance(100);
    const status = controller.getStatus();
    expect(status.validSamples).toBe(3);
    expect(status.sampleRateHz).toBe(3);
    expect(status.lastSampleAgeMs).toBe(100);
    expect(status.state).toBe('waiting');

    clock.advance(1000);
    const old = controller.getStatus();
    expect(old.sampleRateHz).toBe(0);
    expect(old.lastSampleAgeMs).toBe(1100);
  });

  it('returns a fresh status object each call', async () => {
    const { win, controller } = createHarness();
    await controller.enable();
    emitOrientation(win, 0, 0, 0);
    const first = controller.getStatus();
    first.validSamples = 999;
    first.message = 'mutated';
    expect(controller.getStatus().validSamples).toBe(1);
    expect(controller.getStatus().message).toBe('Hold comfortably, then tap Calibrate.');
  });

  it('falls back to Touch after 2 s without a valid sample and fires onFallback once', async () => {
    const { clock, win, controller, onFallback } = createHarness();
    await controller.enable();
    clock.advance(1999);
    expect(controller.getStatus().state).toBe('waiting');
    expect(onFallback).not.toHaveBeenCalled();

    clock.advance(1);
    expect(controller.getStatus()).toMatchObject({
      permission: 'granted',
      state: 'stale',
      calibrated: false,
      message: 'No motion readings — falling back to Touch.',
    });
    expect(win.listenerCount('deviceorientation')).toBe(0);
    expect(onFallback).toHaveBeenCalledTimes(1);
    expect(onFallback).toHaveBeenCalledWith('no-samples');

    clock.advance(5000);
    expect(onFallback).toHaveBeenCalledTimes(1);
  });

  it('cancels the no-sample timeout when a valid sample arrives in time', async () => {
    const { clock, win, controller, onFallback } = createHarness();
    await controller.enable();
    clock.advance(1999);
    emitOrientation(win, 0, 0, 0);
    clock.advance(1);
    expect(controller.getStatus().state).toBe('waiting');
    expect(onFallback).not.toHaveBeenCalled();
  });
});

describe('calibration', () => {
  it('reports not_enabled before enable or after denial', async () => {
    const { win, controller } = createHarness();
    await expect(controller.calibrate()).resolves.toEqual({ ok: false, reason: 'not_enabled' });
    const denied = createHarness();
    denied.win.DeviceOrientationEvent = createOrientationCtor(() => Promise.resolve('denied'));
    await denied.controller.enable();
    await expect(denied.controller.calibrate()).resolves.toEqual({
      ok: false,
      reason: 'not_enabled',
    });
    expect(win.listenerCount('deviceorientation')).toBe(0);
  });

  it('collects stable samples and activates on success', async () => {
    const { clock, win, controller } = createHarness();
    await controller.enable();
    const result = await calibrateStable({ clock, win, controller, onFallback: vi.fn() });
    expect(result.ok).toBe(true);
    expect(result.spreadDeg).toBeLessThanOrEqual(0.001);
    const status = controller.getStatus();
    expect(status).toMatchObject({
      state: 'active',
      calibrated: true,
      message: 'Motion active',
      permission: 'granted',
    });
  });

  it('resets calibration on resize and orientationchange and requires explicit recalibration', async () => {
    for (const eventName of ['resize', 'orientationchange']) {
      const harness = createHarness();
      const { clock, win, controller } = harness;
      await controller.enable();
      await calibrateStable(harness);
      emitOrientation(win, 0, 0, 5);
      expect(controller.update(0.05).active).toBe(true);

      win.emit(eventName, {});

      expect(controller.getStatus()).toMatchObject({
        permission: 'granted',
        state: 'waiting',
        calibrated: false,
        message: 'Screen geometry changed. Recalibrate motion.',
      });
      expect(controller.update(0.05).active).toBe(false);
      // A reset is not a sensor-loss fallback and must not fire timers later.
      clock.advance(5000);
      expect(harness.onFallback).not.toHaveBeenCalled();
      for (const type of ['deviceorientation', 'resize', 'orientationchange']) {
        expect(win.listenerCount(type)).toBe(1);
      }

      // Explicit recalibration recovers full motion aim in the new geometry.
      await calibrateStable(harness);
      emitOrientation(win, 0, 0, 5);
      expect(controller.getStatus()).toMatchObject({ state: 'active', calibrated: true });
      expect(controller.update(0.05).active).toBe(true);

      controller.suspend();
      for (const type of ['deviceorientation', 'resize', 'orientationchange']) {
        expect(win.listenerCount(type)).toBe(0);
      }
    }
  });

  it('rejects insufficient samples after the 350 ms window', async () => {
    const { clock, win, controller } = createHarness();
    await controller.enable();
    const promise = controller.calibrate();
    emitOrientation(win, 0, 0, 0);
    clock.advance(50);
    emitOrientation(win, 0, 0, 0);
    clock.advance(CALIBRATION_DURATION_MS);
    const result = await promise;
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('insufficient_samples');
    expect(controller.getStatus()).toMatchObject({
      state: 'waiting',
      calibrated: false,
      message: 'Not enough motion readings — hold still and retry.',
    });
  });

  it('rejects unstable samples', async () => {
    const { clock, win, controller } = createHarness();
    await controller.enable();
    const promise = controller.calibrate();
    for (const beta of [0, 20, 0, 20, 0, 20]) {
      emitOrientation(win, 0, beta, 0);
      clock.advance(50);
    }
    clock.advance(100);
    const result = await promise;
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('unstable');
    expect(result.spreadDeg).toBeGreaterThan(8);
    expect(controller.getStatus()).toMatchObject({
      state: 'waiting',
      calibrated: false,
      message: 'Hold steady and try again.',
    });
  });

  it('returns already_running for a second concurrent calibration', async () => {
    const { clock, win, controller } = createHarness();
    await controller.enable();
    const first = controller.calibrate();
    await expect(controller.calibrate()).resolves.toEqual({
      ok: false,
      reason: 'already_running',
    });
    emitOrientation(win, 0, 0, 0);
    clock.advance(CALIBRATION_DURATION_MS + 10);
    await expect(first).resolves.toMatchObject({ ok: false, reason: 'insufficient_samples' });
  });

  it('uses the documented minimum sample count', async () => {
    const { clock, win, controller } = createHarness();
    await controller.enable();
    const promise = controller.calibrate();
    for (let i = 0; i < CALIBRATION_MIN_SAMPLES - 1; i += 1) {
      emitOrientation(win, 0, 0, 0);
      clock.advance(20);
    }
    clock.advance(CALIBRATION_DURATION_MS);
    await expect(promise).resolves.toMatchObject({ ok: false, reason: 'insufficient_samples' });
  });

  it('reads screen.orientation.angle when correcting samples', async () => {
    const harness = createHarness();
    const { clock, win, controller } = harness;
    win.screen.orientation.angle = 90;
    await controller.enable();
    const promise = controller.calibrate();
    for (let i = 0; i < 6; i += 1) {
      emitOrientation(win, 90, 0, 0);
      clock.advance(50);
    }
    clock.advance(100);
    await expect(promise).resolves.toMatchObject({ ok: true });

    emitOrientation(win, 90, 0, 0);
    expect(controller.update(1 / 60).rollDeg).toBeCloseTo(0, 5);
    emitOrientation(win, 110, 0, 0);
    expect(controller.update(1 / 60).rollDeg).toBeCloseTo(20, 5);
  });
});

describe('motion mode', () => {
  it('produces zero rates at neutral and signed smoothed rates after a tilt', async () => {
    const harness = createHarness();
    const { clock, win, controller } = harness;
    await controller.enable();
    await calibrateStable(harness);
    controller.setMode('motion');

    const neutral = controller.update(1 / 60);
    expect(neutral.active).toBe(true);
    expect(neutral.motionYawRateDegS).toBe(0);
    expect(neutral.motionPitchRateDegS).toBe(0);

    emitOrientation(win, 0, 20, 0);
    const first = controller.update(1 / 60);
    expect(first.pitchDeg).toBeCloseTo(20, 5);
    expect(first.motionPitchRateDegS).toBeGreaterThan(0);
    expect(first.motionYawRateDegS).toBeCloseTo(0, 9);

    for (let i = 0; i < 60; i += 1) controller.update(1 / 60);
    const settled = controller.update(1 / 60);
    expect(settled.motionPitchRateDegS).toBeCloseTo(74.7, 0);

    emitOrientation(win, 20, 0, 0);
    const rollFirst = controller.update(1 / 60);
    expect(rollFirst.rollDeg).toBeCloseTo(20, 5);
    expect(rollFirst.motionYawRateDegS).toBeGreaterThan(0);
    for (let i = 0; i < 60; i += 1) controller.update(1 / 60);
    const rollSettled = controller.update(1 / 60);
    expect(rollSettled.motionYawRateDegS).toBeCloseTo(108.7, 0);
    expect(rollSettled.motionPitchRateDegS).toBeCloseTo(0, 0);
    clock.advance(10);
  });

  it('returns inactive zeros when not calibrated or stale', async () => {
    const harness = createHarness();
    const { controller } = harness;
    await controller.enable();
    const waiting = controller.update(1 / 60);
    expect(waiting).toMatchObject({
      active: false,
      motionYawRateDegS: 0,
      motionPitchRateDegS: 0,
      hybridYawDeltaDeg: 0,
      hybridPitchDeltaDeg: 0,
    });
    await calibrateStable(harness);
    harness.clock.advance(500);
    expect(controller.getStatus().state).toBe('stale');
    expect(controller.update(1 / 60).active).toBe(false);
  });
});

describe('hybrid mode', () => {
  it('emits a bounded fine delta and consumes it once', async () => {
    const harness = createHarness();
    const { clock, win, controller } = harness;
    await controller.enable();
    await calibrateStable(harness);
    controller.setMode('hybrid');

    emitOrientation(win, 0, 0, 0);
    clock.advance(20);
    emitOrientation(win, 0, 20, 0);
    const frame = controller.update(1 / 60);
    expect(frame.active).toBe(true);
    expect(frame.hybridPitchDeltaDeg).toBeGreaterThan(0);
    expect(frame.hybridPitchDeltaDeg).toBeLessThanOrEqual(10);
    expect(frame.hybridYawDeltaDeg).toBeCloseTo(0, 9);

    const consumed = controller.update(1 / 60);
    expect(consumed.hybridPitchDeltaDeg).toBe(0);
    expect(consumed.hybridYawDeltaDeg).toBe(0);
  });

  it('suppresses deltas below the 0.6 deg/s jitter threshold', async () => {
    const harness = createHarness();
    const { clock, win, controller } = harness;
    await controller.enable();
    await calibrateStable(harness);
    controller.setMode('hybrid');

    emitOrientation(win, 0, 0, 0);
    clock.advance(20);
    emitOrientation(win, 0, 0.005, 0);
    const frame = controller.update(1 / 60);
    expect(frame.hybridPitchDeltaDeg).toBe(0);
    expect(frame.hybridYawDeltaDeg).toBe(0);
  });

  it('resets pending deltas on setMode', async () => {
    const harness = createHarness();
    const { clock, win, controller } = harness;
    await controller.enable();
    await calibrateStable(harness);
    controller.setMode('hybrid');
    emitOrientation(win, 0, 0, 0);
    clock.advance(20);
    emitOrientation(win, 0, 20, 0);

    controller.setMode('motion');
    const frame = controller.update(1 / 60);
    expect(frame.hybridPitchDeltaDeg).toBe(0);
    expect(frame.hybridYawDeltaDeg).toBe(0);
  });
});

describe('stale and fallback while active', () => {
  it('goes stale after 500 ms, suppresses aim, then requires recalibration', async () => {
    const harness = createHarness();
    const { clock, win, controller, onFallback } = harness;
    await controller.enable();
    await calibrateStable(harness);
    emitOrientation(win, 0, 0, 0);

    clock.advance(499);
    expect(controller.getStatus().state).toBe('active');
    clock.advance(1);
    expect(controller.getStatus()).toMatchObject({
      state: 'stale',
      calibrated: false,
      message: 'Motion paused (stale sensor). Tap Calibrate to re-enable.',
    });
    expect(controller.update(1 / 60).active).toBe(false);
    expect(onFallback).not.toHaveBeenCalled();

    clock.advance(100);
    emitOrientation(win, 0, 0, 0);
    expect(controller.getStatus()).toMatchObject({
      state: 'waiting',
      calibrated: false,
      message: 'Sensor resumed. Tap Calibrate to re-enable motion.',
    });
    expect(controller.update(1 / 60).active).toBe(false);
    clock.advance(5000);
    expect(onFallback).not.toHaveBeenCalled();
    expect(controller.getStatus().state).toBe('waiting');
  });

  it('falls back after 2 s total and fires onFallback once with listeners removed', async () => {
    const harness = createHarness();
    const { clock, win, controller, onFallback } = harness;
    await controller.enable();
    await calibrateStable(harness);
    emitOrientation(win, 0, 0, 0);

    clock.advance(500);
    expect(controller.getStatus().state).toBe('stale');
    clock.advance(1499);
    expect(onFallback).not.toHaveBeenCalled();
    clock.advance(1);
    expect(onFallback).toHaveBeenCalledTimes(1);
    expect(onFallback).toHaveBeenCalledWith('signal-lost');
    expect(controller.getStatus()).toMatchObject({
      state: 'stale',
      calibrated: false,
      message: 'Motion signal lost — falling back to Touch.',
    });
    expect(win.listenerCount('deviceorientation')).toBe(0);
    clock.advance(5000);
    expect(onFallback).toHaveBeenCalledTimes(1);
  });
});

describe('suspend and dispose', () => {
  it('suspend clears listeners, timers and calibration while retaining permission', async () => {
    const harness = createHarness();
    const { clock, win, controller } = harness;
    const requestPermission = vi.fn(() => Promise.resolve('granted'));
    win.DeviceOrientationEvent = createOrientationCtor(requestPermission);
    await controller.enable();
    const calibration = controller.calibrate();
    expect(win.listenerCount('deviceorientation')).toBe(1);
    expect(clock.pendingCount()).toBeGreaterThan(0);

    controller.suspend();
    await expect(calibration).resolves.toEqual({ ok: false, reason: 'not_enabled' });
    expect(win.listenerCount('deviceorientation')).toBe(0);
    expect(clock.pendingCount()).toBe(0);
    expect(controller.getStatus()).toMatchObject({
      permission: 'granted',
      state: 'off',
      calibrated: false,
      validSamples: 0,
      lastSampleAgeMs: null,
      message: 'Motion is off.',
    });
    controller.suspend();
    expect(controller.getStatus().state).toBe('off');
  });

  it('suspend after active clears the neutral pose and pending deltas', async () => {
    const harness = createHarness();
    const { win, controller } = harness;
    await controller.enable();
    await calibrateStable(harness);
    controller.setMode('hybrid');
    emitOrientation(win, 0, 0, 0);
    harness.clock.advance(20);
    emitOrientation(win, 0, 20, 0);
    controller.suspend();
    expect(controller.getStatus().state).toBe('off');
    expect(controller.update(1 / 60).active).toBe(false);
  });

  it('dispose settles calibration, removes listeners/timers and is idempotent', async () => {
    const harness = createHarness();
    const { clock, win, controller } = harness;
    await controller.enable();
    const calibration = controller.calibrate();
    controller.dispose();
    await expect(calibration).resolves.toEqual({ ok: false, reason: 'not_enabled' });
    expect(win.listenerCount('deviceorientation')).toBe(0);
    expect(clock.pendingCount()).toBe(0);
    expect(controller.getStatus().state).toBe('off');

    controller.dispose();
    emitOrientation(win, 0, 20, 0);
    expect(controller.getStatus().validSamples).toBe(0);
    expect(win.listenerCount('deviceorientation')).toBe(0);
    await controller.enable();
    expect(win.listenerCount('deviceorientation')).toBe(0);
    expect(controller.getStatus().state).toBe('off');
    expect(controller.update(1 / 60).active).toBe(false);
    await expect(controller.calibrate()).resolves.toEqual({ ok: false, reason: 'not_enabled' });
  });
});

describe('tuning', () => {
  it('clamps motion sensitivity and defaults non-finite values', async () => {
    const harness = createHarness();
    const { win, controller } = harness;
    await controller.enable();
    await calibrateStable(harness);
    emitOrientation(win, 0, 25, 0);
    controller.setMode('motion');

    controller.setTuning({ motionSensitivity: 0.01 });
    for (let i = 0; i < 60; i += 1) controller.update(1 / 60);
    expect(controller.update(1 / 60).motionPitchRateDegS).toBeCloseTo(44, 0);

    controller.setTuning({ motionSensitivity: 99 });
    for (let i = 0; i < 60; i += 1) controller.update(1 / 60);
    expect(controller.update(1 / 60).motionPitchRateDegS).toBeCloseTo(150, 0);

    controller.setTuning({ motionSensitivity: Number.NaN });
    for (let i = 0; i < 60; i += 1) controller.update(1 / 60);
    expect(controller.update(1 / 60).motionPitchRateDegS).toBeCloseTo(110, 0);
  });

  it('clamps hybrid sensitivity and defaults non-finite values', async () => {
    const harness = createHarness();
    const { clock, win, controller } = harness;
    await controller.enable();
    await calibrateStable(harness);
    controller.setMode('hybrid');

    controller.setTuning({ hybridSensitivity: 0.01 });
    emitOrientation(win, 0, 0, 0);
    clock.advance(20);
    emitOrientation(win, 0, 1, 0);
    const low = controller.update(1 / 60).hybridPitchDeltaDeg;

    controller.setTuning({ hybridSensitivity: 99 });
    controller.setMode('hybrid');
    emitOrientation(win, 0, 1, 0);
    clock.advance(20);
    emitOrientation(win, 0, 2, 0);
    const high = controller.update(1 / 60).hybridPitchDeltaDeg;

    controller.setTuning({ hybridSensitivity: Number.NaN });
    controller.setMode('hybrid');
    emitOrientation(win, 0, 2, 0);
    clock.advance(20);
    emitOrientation(win, 0, 3, 0);
    const defaulted = controller.update(1 / 60).hybridPitchDeltaDeg;

    expect(low).toBeGreaterThan(0);
    expect(high).toBeGreaterThan(low);
    expect(defaulted).toBeGreaterThan(low);
    expect(defaulted).toBeLessThan(high);
    expect(high).toBeLessThanOrEqual(10);
  });
});
