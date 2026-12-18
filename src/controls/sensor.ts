import type {
  AimMode,
  CalibrationResult,
  SensorFrame,
  SensorPermission,
  SensorStatus,
  SensorTuning,
} from './types';

/**
 * P0 WP2 contract — DeviceOrientation permission/calibration adapter.
 * Replace this stub with the real implementation; keep exported names/signatures stable.
 */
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
}

export interface SensorController {
  /**
   * Must be invoked synchronously from an explicit user gesture (Enable motion tap).
   * Handles DeviceOrientationEvent.requestPermission (+ DeviceMotionEvent.requestPermission when present),
   * registers listeners once on success, resolves with resulting permission.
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

export function createSensorController(_options: SensorControllerOptions = {}): SensorController {
  const status: SensorStatus = {
    permission: 'unknown',
    state: 'off',
    sampleRateHz: 0,
    validSamples: 0,
    lastSampleAgeMs: null,
    calibrated: false,
    message: '',
  };
  return {
    enable: async () => 'unsupported',
    suspend: () => {},
    calibrate: async () => ({ ok: false, reason: 'not_enabled' }),
    update: () => ({
      active: false,
      rollDeg: 0,
      pitchDeg: 0,
      motionYawRateDegS: 0,
      motionPitchRateDegS: 0,
      hybridYawDeltaDeg: 0,
      hybridPitchDeltaDeg: 0,
    }),
    setMode: () => {},
    setTuning: () => {},
    getStatus: () => status,
    dispose: () => {},
  };
}
