import type {
  AimMode,
  CalibrationResult,
  SensorFrame,
  SensorPermission,
  SensorState,
  SensorStatus,
  SensorTuning,
} from './types';
import type { Quat } from './sensor-math';
import {
  HYBRID_TUNING,
  MOTION_TUNING,
  calibrationFromSamples,
  hybridDelta,
  motionRates,
  quatFromDeviceOrientation,
  relativePose,
  screenCorrectedQuat,
  smoothExponential,
} from './sensor-math';

/**
 * P0 WP2 — DeviceOrientation permission/calibration adapter.
 *
 * Intentionally reads only successive `deviceorientation` samples. DeviceMotionEvent is never
 * requested or subscribed: Hybrid fine aim is derived from the delta between successive
 * orientation quaternions, not from rotationRate integration. No camera, microphone, location,
 * network or console logging is used. Raw orientation values are not persisted or logged.
 *
 * Permission notes: iOS requires `DeviceOrientationEvent.requestPermission()` synchronously
 * from the user gesture. This adapter calls it (when present) before its first await. Android
 * exposes events without that API; events are still treated as unavailable until a finite
 * sample actually arrives (2 s no-sample fallback).
 *
 * Mathematical sign/axis conventions live in sensor-math.ts. Real-device accuracy is NOT
 * claimed by unit tests; physical Android/iOS UAT is required.
 */

export const CALIBRATION_DURATION_MS = 350;
export const CALIBRATION_MIN_SAMPLES = 5;

export interface SensorControllerOptions {
  /** Injectable for tests; defaults to global window. */
  win?: Window;
  /** Injectable monotonic clock in ms (default performance.now). */
  now?: () => number;
  /** Max wait for first valid sample after enable (default 2000ms) then fallback. */
  requestTimeoutMs?: number;
  /** No-sample threshold that pauses motion + suppresses auto (default 500ms). */
  staleAfterMs?: number;
  /** No-sample threshold after which onFallback('signal-lost'|'no-samples') fires (default 2000ms). */
  fallbackAfterMs?: number;
  /** Called once per enabled session when the sensor is lost/unavailable; host falls back to Touch + notice. */
  onFallback?: (reason: string) => void;
  /** Additive test hook; all adapter timers go through these. */
  setTimeoutFn?: (fn: () => void, ms: number) => number;
  /** Additive test hook; pairs with setTimeoutFn. */
  clearTimeoutFn?: (id: number) => void;
}

export interface SensorController {
  /**
   * Must be invoked synchronously from an explicit user gesture (Enable motion tap).
   * Handles DeviceOrientationEvent.requestPermission (DeviceMotionEvent is intentionally not
   * requested), registers listeners once on success, resolves with resulting permission.
   */
  enable(): Promise<SensorPermission>;
  /** Stop listeners, clear calibration, keep permission knowledge; explicit enable() required again. */
  suspend(): void;
  /** Collect stable samples over ~350ms (min 5); resolves ok/neutral or a failure reason. */
  calibrate(): Promise<CalibrationResult>;
  /** Advance smoothing/integration using dtS (fixed step preferred); returns aim frame for this step. */
  update(dtS: number): SensorFrame;
  /** 'motion' uses rate mapping; 'hybrid' uses fine delta mapping. */
  setMode(mode: Exclude<AimMode, 'touch'>): void;
  setTuning(tuning: Partial<SensorTuning>): void;
  getStatus(): SensorStatus;
  /** Remove all listeners/timers; no sensor reads after dispose. */
  dispose(): void;
}

interface OrientationEventLike {
  alpha?: unknown;
  beta?: unknown;
  gamma?: unknown;
}

interface OrientationCtorLike {
  requestPermission?: () => Promise<string>;
}

interface CalibrationSession {
  samples: Quat[];
  timerId: number | null;
  resolve: (result: CalibrationResult) => void;
}

const ZERO_FRAME: SensorFrame = {
  active: false,
  rollDeg: 0,
  pitchDeg: 0,
  motionYawRateDegS: 0,
  motionPitchRateDegS: 0,
  hybridYawDeltaDeg: 0,
  hybridPitchDeltaDeg: 0,
};

function finite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function sanitizeMs(value: unknown, fallback: number): number {
  return finite(value) && value >= 0 ? value : fallback;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function createSensorController(options: SensorControllerOptions = {}): SensorController {
  const win: Window | undefined =
    options.win ?? (typeof globalThis.window === 'undefined' ? undefined : globalThis.window);
  const now =
    options.now ??
    (() => {
      const perf = win?.performance;
      if (perf && typeof perf.now === 'function') return perf.now();
      return Date.now();
    });
  const requestTimeoutMs = sanitizeMs(options.requestTimeoutMs, 2000);
  const staleAfterMs = sanitizeMs(options.staleAfterMs, 500);
  const fallbackAfterMs = sanitizeMs(options.fallbackAfterMs, 2000);
  const setTimeoutFn =
    options.setTimeoutFn ??
    ((fn: () => void, ms: number): number => globalThis.setTimeout(fn, ms) as unknown as number);
  const clearTimeoutFn =
    options.clearTimeoutFn ??
    ((id: number): void => {
      globalThis.clearTimeout(id);
    });
  const onFallback = options.onFallback;

  let disposed = false;
  let listenersActive = false;
  let permission: SensorPermission = 'unknown';
  let state: SensorState = 'off';
  let message = 'Motion is off.';
  let calibrated = false;
  let validSamples = 0;
  let lastSampleAt: number | null = null;
  let sampleTimestamps: number[] = [];
  let latestQuat: Quat | null = null;
  let neutral: Quat | null = null;
  let previousCorrected: Quat | null = null;
  let previousSampleAt = 0;
  let motionSensitivity = 1;
  let hybridSensitivity: number = HYBRID_TUNING.defaultGain;
  let mode: Exclude<AimMode, 'touch'> = 'motion';
  let smoothedYawRate = 0;
  let smoothedPitchRate = 0;
  let smoothedHybridYaw = 0;
  let smoothedHybridPitch = 0;
  let pendingHybridYaw = 0;
  let pendingHybridPitch = 0;
  let fallbackFired = false;
  let enableGeneration = 0;
  let enablePromise: Promise<SensorPermission> | null = null;
  let noSampleTimer: number | null = null;
  let staleTimer: number | null = null;
  let fallbackTimer: number | null = null;
  let calibrationSession: CalibrationSession | null = null;

  function clearTimer(id: number | null): null {
    if (id !== null) clearTimeoutFn(id);
    return null;
  }

  function clearNoSampleTimer(): void {
    noSampleTimer = clearTimer(noSampleTimer);
  }

  function clearStaleTimer(): void {
    staleTimer = clearTimer(staleTimer);
  }

  function clearFallbackTimer(): void {
    fallbackTimer = clearTimer(fallbackTimer);
  }

  function clearAllTimers(): void {
    clearNoSampleTimer();
    clearStaleTimer();
    clearFallbackTimer();
  }

  function settleCalibrationNotEnabled(): void {
    const session = calibrationSession;
    if (!session) return;
    calibrationSession = null;
    session.timerId = clearTimer(session.timerId);
    session.resolve({ ok: false, reason: 'not_enabled' });
  }

  function resetMotionState(): void {
    calibrated = false;
    neutral = null;
    previousCorrected = null;
    previousSampleAt = 0;
    pendingHybridYaw = 0;
    pendingHybridPitch = 0;
    smoothedYawRate = 0;
    smoothedPitchRate = 0;
    smoothedHybridYaw = 0;
    smoothedHybridPitch = 0;
  }

  function resetSession(): void {
    clearAllTimers();
    settleCalibrationNotEnabled();
    resetMotionState();
    latestQuat = null;
    validSamples = 0;
    sampleTimestamps = [];
    lastSampleAt = null;
    fallbackFired = false;
  }

  function handleGeometryChange(): void {
    if (disposed || !listenersActive) return;
    // The screen frame may have rotated or resized; old neutral pose is no longer valid.
    clearAllTimers();
    settleCalibrationNotEnabled();
    resetMotionState();
    latestQuat = null;
    validSamples = 0;
    sampleTimestamps = [];
    lastSampleAt = null;
    fallbackFired = false;
    if (
      state !== 'off' &&
      state !== 'requesting' &&
      state !== 'denied' &&
      state !== 'unsupported'
    ) {
      state = 'waiting';
      message = 'Screen geometry changed. Recalibrate motion.';
    }
  }

  function removeListeners(): void {
    if (!listenersActive) return;
    if (win) {
      win.removeEventListener('deviceorientation', onDeviceOrientation);
      win.removeEventListener('resize', handleGeometryChange);
      win.removeEventListener('orientationchange', handleGeometryChange);
    }
    listenersActive = false;
  }

  function addListeners(): void {
    if (listenersActive || !win) return;
    win.addEventListener('deviceorientation', onDeviceOrientation);
    win.addEventListener('resize', handleGeometryChange);
    win.addEventListener('orientationchange', handleGeometryChange);
    listenersActive = true;
  }

  function readScreenAngle(): number {
    if (!win) return 0;
    const screenLike = win.screen as unknown as { orientation?: { angle?: unknown } };
    const angle = screenLike?.orientation?.angle;
    if (finite(angle)) return angle;
    const legacy = (win as unknown as { orientation?: unknown }).orientation;
    return finite(legacy) ? legacy : 0;
  }

  function pruneSampleTimestamps(reference: number): void {
    const cutoff = reference - 1000;
    while (sampleTimestamps.length > 0) {
      const oldest = sampleTimestamps[0];
      if (oldest === undefined || oldest >= cutoff) break;
      sampleTimestamps.shift();
    }
  }

  function scheduleStaleTimer(): void {
    clearStaleTimer();
    if (!listenersActive || state !== 'active' || !calibrated) return;
    staleTimer = setTimeoutFn(() => {
      staleTimer = null;
      if (disposed || !listenersActive || state !== 'active' || !calibrated) return;
      const last = lastSampleAt;
      if (last !== null && now() - last < staleAfterMs) {
        scheduleStaleTimer();
        return;
      }
      calibrated = false;
      state = 'stale';
      neutral = null;
      previousCorrected = null;
      pendingHybridYaw = 0;
      pendingHybridPitch = 0;
      smoothedHybridYaw = 0;
      smoothedHybridPitch = 0;
      smoothedYawRate = 0;
      smoothedPitchRate = 0;
      message = 'Motion paused (stale sensor). Tap Calibrate to re-enable.';
      const remaining =
        last === null
          ? Math.max(0, fallbackAfterMs - staleAfterMs)
          : Math.max(0, fallbackAfterMs - (now() - last));
      fallbackTimer = setTimeoutFn(() => {
        fallbackTimer = null;
        if (disposed || !listenersActive) return;
        if (lastSampleAt !== null && now() - lastSampleAt < fallbackAfterMs) return;
        settleCalibrationNotEnabled();
        removeListeners();
        calibrated = false;
        state = 'stale';
        message = 'Motion signal lost — falling back to Touch.';
        if (!fallbackFired) {
          fallbackFired = true;
          onFallback?.('signal-lost');
        }
        clearAllTimers();
      }, remaining);
    }, staleAfterMs);
  }

  function scheduleNoSampleTimeout(): void {
    clearNoSampleTimer();
    noSampleTimer = setTimeoutFn(() => {
      noSampleTimer = null;
      if (disposed || !listenersActive) return;
      if (lastSampleAt !== null && validSamples > 0) return;
      settleCalibrationNotEnabled();
      removeListeners();
      calibrated = false;
      state = 'stale';
      neutral = null;
      message = 'No motion readings — falling back to Touch.';
      if (!fallbackFired) {
        fallbackFired = true;
        onFallback?.('no-samples');
      }
      clearAllTimers();
    }, requestTimeoutMs);
  }

  function onDeviceOrientation(event: DeviceOrientationEvent): void {
    if (disposed || !listenersActive) return;
    const sample = event as unknown as OrientationEventLike;
    if (!finite(sample.alpha) || !finite(sample.beta) || !finite(sample.gamma)) return;

    const timestamp = now();
    validSamples += 1;
    sampleTimestamps.push(timestamp);
    pruneSampleTimestamps(timestamp);
    lastSampleAt = timestamp;
    clearNoSampleTimer();

    const corrected = screenCorrectedQuat(
      quatFromDeviceOrientation(sample.alpha, sample.beta, sample.gamma),
      readScreenAngle(),
    );

    const wasActive = state === 'active' && calibrated;
    if (calibrationSession) calibrationSession.samples.push(corrected);

    if (state === 'stale') {
      state = 'waiting';
      calibrated = false;
      neutral = null;
      previousCorrected = null;
      pendingHybridYaw = 0;
      pendingHybridPitch = 0;
      smoothedHybridYaw = 0;
      smoothedHybridPitch = 0;
      smoothedYawRate = 0;
      smoothedPitchRate = 0;
      message = 'Sensor resumed. Tap Calibrate to re-enable motion.';
    }

    if (wasActive && mode === 'hybrid' && previousCorrected) {
      const dt = (timestamp - previousSampleAt) / 1000;
      const delta = hybridDelta(corrected, previousCorrected, dt, hybridSensitivity);
      if (!delta.suppressed) {
        smoothedHybridYaw = smoothExponential(
          smoothedHybridYaw,
          delta.yawDeltaDeg,
          dt,
          HYBRID_TUNING.lowpassTauS,
        );
        smoothedHybridPitch = smoothExponential(
          smoothedHybridPitch,
          delta.pitchDeltaDeg,
          dt,
          HYBRID_TUNING.lowpassTauS,
        );
        pendingHybridYaw += smoothedHybridYaw;
        pendingHybridPitch += smoothedHybridPitch;
      } else {
        smoothedHybridYaw = 0;
        smoothedHybridPitch = 0;
      }
    }

    if (wasActive || (state === 'active' && calibrated)) {
      previousCorrected = corrected;
      previousSampleAt = timestamp;
    }

    latestQuat = corrected;
    clearStaleTimer();
    clearFallbackTimer();
    if (state === 'active' && calibrated) scheduleStaleTimer();
  }

  async function runEnable(): Promise<SensorPermission> {
    const generation = ++enableGeneration;
    state = 'requesting';
    message = 'Requesting motion permission...';
    if (permission !== 'granted' && permission !== 'denied') permission = 'prompt';

    if (!win) {
      permission = 'unsupported';
      state = 'unsupported';
      message = 'Motion sensing is not available in this browser.';
      return 'unsupported';
    }
    if (!win.isSecureContext) {
      permission = 'unsupported';
      state = 'unsupported';
      message = 'Motion needs a secure (HTTPS) page.';
      return 'unsupported';
    }
    const ctor = (win as unknown as { DeviceOrientationEvent?: unknown }).DeviceOrientationEvent;
    const ctorAvailable = typeof ctor === 'function' || (typeof ctor === 'object' && ctor !== null);
    if (!ctorAvailable) {
      permission = 'unsupported';
      state = 'unsupported';
      message = 'Motion sensing is not available in this browser.';
      return 'unsupported';
    }

    const permissionCtor = ctor as OrientationCtorLike;
    const requestPermission = permissionCtor.requestPermission;
    if (permission !== 'granted' && typeof requestPermission === 'function') {
      let result: string;
      try {
        result = await requestPermission.call(permissionCtor);
      } catch {
        if (generation !== enableGeneration || disposed) return permission;
        permission = 'denied';
        state = 'denied';
        calibrated = false;
        message = 'Motion permission denied.';
        clearAllTimers();
        return 'denied';
      }
      if (generation !== enableGeneration || disposed) {
        return permission;
      }
      if (result !== 'granted') {
        permission = 'denied';
        state = 'denied';
        calibrated = false;
        message = 'Motion permission denied.';
        clearAllTimers();
        return 'denied';
      }
      permission = 'granted';
    } else if (permission === 'denied') {
      state = 'denied';
      calibrated = false;
      message = 'Motion permission denied.';
      return 'denied';
    } else {
      permission = 'granted';
    }

    if (generation !== enableGeneration || disposed) {
      state = 'off';
      message = 'Motion is off.';
      return permission;
    }

    resetSession();
    addListeners();
    state = 'waiting';
    calibrated = false;
    message = 'Hold comfortably, then tap Calibrate.';
    scheduleNoSampleTimeout();
    return 'granted';
  }

  function enable(): Promise<SensorPermission> {
    if (disposed) {
      return Promise.resolve(
        permission === 'unknown' || permission === 'prompt' ? 'unsupported' : permission,
      );
    }
    if (listenersActive) return Promise.resolve(permission);
    if (state === 'requesting' && enablePromise) return enablePromise;
    const pending = runEnable();
    enablePromise = pending;
    const clearPending = (): void => {
      if (enablePromise === pending) enablePromise = null;
    };
    void pending.then(clearPending, clearPending);
    return pending;
  }

  function suspend(): void {
    settleCalibrationNotEnabled();
    removeListeners();
    clearAllTimers();
    enableGeneration += 1;
    enablePromise = null;
    resetMotionState();
    latestQuat = null;
    validSamples = 0;
    sampleTimestamps = [];
    lastSampleAt = null;
    fallbackFired = false;
    state = 'off';
    message = 'Motion is off.';
    if (permission === 'prompt') permission = 'unknown';
  }

  function calibrate(): Promise<CalibrationResult> {
    if (disposed) return Promise.resolve({ ok: false, reason: 'not_enabled' });
    if (
      !listenersActive ||
      permission !== 'granted' ||
      state === 'off' ||
      state === 'requesting' ||
      state === 'denied' ||
      state === 'unsupported'
    ) {
      return Promise.resolve({ ok: false, reason: 'not_enabled' });
    }
    if (calibrationSession) return Promise.resolve({ ok: false, reason: 'already_running' });

    calibrated = false;
    state = 'waiting';
    neutral = null;
    previousCorrected = null;
    previousSampleAt = 0;
    pendingHybridYaw = 0;
    pendingHybridPitch = 0;
    smoothedHybridYaw = 0;
    smoothedHybridPitch = 0;
    smoothedYawRate = 0;
    smoothedPitchRate = 0;
    message = 'Hold still — calibrating...';
    clearStaleTimer();

    return new Promise<CalibrationResult>((resolve) => {
      const session: CalibrationSession = {
        samples: [],
        timerId: null,
        resolve,
      };
      calibrationSession = session;
      session.timerId = setTimeoutFn(finishCalibration, CALIBRATION_DURATION_MS);
    });
  }

  function finishCalibration(): void {
    const session = calibrationSession;
    if (!session) return;
    calibrationSession = null;
    session.timerId = clearTimer(session.timerId);
    if (disposed) {
      session.resolve({ ok: false, reason: 'not_enabled' });
      return;
    }

    const computation = calibrationFromSamples(session.samples, CALIBRATION_MIN_SAMPLES);
    if (computation.ok && computation.neutral) {
      neutral = computation.neutral;
      calibrated = true;
      state = 'active';
      message = 'Motion active';
      previousCorrected = latestQuat;
      previousSampleAt = lastSampleAt ?? now();
      pendingHybridYaw = 0;
      pendingHybridPitch = 0;
      smoothedHybridYaw = 0;
      smoothedHybridPitch = 0;
      smoothedYawRate = 0;
      smoothedPitchRate = 0;
      clearFallbackTimer();
      scheduleStaleTimer();
      session.resolve({ ok: true, spreadDeg: computation.spreadDeg });
      return;
    }

    calibrated = false;
    neutral = null;
    previousCorrected = null;
    pendingHybridYaw = 0;
    pendingHybridPitch = 0;
    smoothedHybridYaw = 0;
    smoothedHybridPitch = 0;
    state = listenersActive ? 'waiting' : 'stale';
    message =
      computation.reason === 'unstable'
        ? 'Hold steady and try again.'
        : 'Not enough motion readings — hold still and retry.';
    session.resolve({
      ok: false,
      reason: computation.reason ?? 'error',
      spreadDeg: computation.spreadDeg,
    });
  }

  function update(dtS: number): SensorFrame {
    const latest = latestQuat;
    const neutralQuat = neutral;
    const canPose = calibrated && latest !== null && neutralQuat !== null;
    const pose = canPose ? relativePose(neutralQuat, latest) : { rollDeg: 0, pitchDeg: 0 };
    const active =
      !disposed && calibrated && listenersActive && latest !== null && state === 'active';

    if (!active) {
      pendingHybridYaw = 0;
      pendingHybridPitch = 0;
      smoothedHybridYaw = 0;
      smoothedHybridPitch = 0;
      smoothedYawRate = 0;
      smoothedPitchRate = 0;
      return {
        ...ZERO_FRAME,
        rollDeg: canPose ? pose.rollDeg : 0,
        pitchDeg: canPose ? pose.pitchDeg : 0,
      };
    }

    const dt = !finite(dtS) || dtS <= 0 ? 0 : Math.min(dtS, HYBRID_TUNING.maxSampleDtS);
    if (dt <= 0) {
      return {
        ...ZERO_FRAME,
        active: true,
        rollDeg: pose.rollDeg,
        pitchDeg: pose.pitchDeg,
      };
    }

    if (mode === 'motion') {
      const target = motionRates(pose, motionSensitivity);
      smoothedYawRate = smoothExponential(
        smoothedYawRate,
        target.yawRateDegS,
        dt,
        MOTION_TUNING.smoothingTauS,
      );
      smoothedPitchRate = smoothExponential(
        smoothedPitchRate,
        target.pitchRateDegS,
        dt,
        MOTION_TUNING.smoothingTauS,
      );
      pendingHybridYaw = 0;
      pendingHybridPitch = 0;
      return {
        ...ZERO_FRAME,
        active: true,
        rollDeg: pose.rollDeg,
        pitchDeg: pose.pitchDeg,
        motionYawRateDegS: smoothedYawRate,
        motionPitchRateDegS: smoothedPitchRate,
      };
    }

    const hybridYaw = pendingHybridYaw;
    const hybridPitch = pendingHybridPitch;
    pendingHybridYaw = 0;
    pendingHybridPitch = 0;
    return {
      ...ZERO_FRAME,
      active: true,
      rollDeg: pose.rollDeg,
      pitchDeg: pose.pitchDeg,
      hybridYawDeltaDeg: hybridYaw,
      hybridPitchDeltaDeg: hybridPitch,
    };
  }

  function setMode(nextMode: Exclude<AimMode, 'touch'>): void {
    if (nextMode !== 'motion' && nextMode !== 'hybrid') return;
    mode = nextMode;
    smoothedYawRate = 0;
    smoothedPitchRate = 0;
    smoothedHybridYaw = 0;
    smoothedHybridPitch = 0;
    pendingHybridYaw = 0;
    pendingHybridPitch = 0;
    previousCorrected = latestQuat;
    previousSampleAt = lastSampleAt ?? now();
  }

  function setTuning(tuning: Partial<SensorTuning>): void {
    if (!tuning) return;
    if (typeof tuning.motionSensitivity === 'number') {
      motionSensitivity = finite(tuning.motionSensitivity)
        ? clamp(
            tuning.motionSensitivity,
            MOTION_TUNING.motionSensitivityMin,
            MOTION_TUNING.motionSensitivityMax,
          )
        : 1;
    }
    if (typeof tuning.hybridSensitivity === 'number') {
      hybridSensitivity = finite(tuning.hybridSensitivity)
        ? clamp(tuning.hybridSensitivity, HYBRID_TUNING.minGain, HYBRID_TUNING.maxGain)
        : HYBRID_TUNING.defaultGain;
    }
  }

  function getStatus(): SensorStatus {
    const reference = now();
    pruneSampleTimestamps(reference);
    return {
      permission,
      state,
      sampleRateHz: sampleTimestamps.length,
      validSamples,
      lastSampleAgeMs: lastSampleAt === null ? null : Math.max(0, reference - lastSampleAt),
      calibrated,
      message,
    };
  }

  function dispose(): void {
    if (disposed) return;
    suspend();
    disposed = true;
    state = 'off';
    message = 'Motion is off.';
  }

  return {
    enable,
    suspend,
    calibrate,
    update,
    setMode,
    setTuning,
    getStatus,
    dispose,
  };
}
