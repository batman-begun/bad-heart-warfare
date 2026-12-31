/**
 * Control-layer shared contracts (P0).
 * Pure types only: no DOM, Three.js, audio or storage imports.
 * Implementations: pointer.ts / pointer-math.ts (touch), sensor.ts / sensor-math.ts (motion+hybrid),
 * integrated by controller.ts (lead-owned, single source of input gating).
 */

export type AimMode = 'touch' | 'motion' | 'hybrid';
export type FireMode = 'auto' | 'manual';

export type SensorPermission = 'unknown' | 'prompt' | 'granted' | 'denied' | 'unsupported';

/**
 * off          — listeners not registered (initial, suspended, switched to Touch)
 * requesting   — permission prompt / capability probe in progress
 * waiting      — permission granted + listeners on, but not calibrated (or recalibration needed)
 * active       — calibrated and receiving fresh samples; motion/hybrid aim may integrate
 * stale        — was calibrated, no fresh sample for >= staleAfterMs; aim paused, auto suppressed
 * denied       — user/system denied permission (host falls back to Touch)
 * unsupported  — insecure context or no DeviceOrientationEvent (host falls back to Touch)
 */
export type SensorState =
  'off' | 'requesting' | 'waiting' | 'active' | 'stale' | 'denied' | 'unsupported';

export interface AimDelta {
  yawDeltaDeg: number;
  pitchDeltaDeg: number;
}

export interface SensorStatus {
  permission: SensorPermission;
  state: SensorState;
  /** Rolling valid-sample rate over roughly the last second (0 when none). */
  sampleRateHz: number;
  /** Valid finite orientation samples accepted since listeners were registered. */
  validSamples: number;
  /** Age since the last valid sample; null before the first sample. */
  lastSampleAgeMs: number | null;
  calibrated: boolean;
  /** Short user-facing status/instruction, e.g. "Hold comfortably, tap Calibrate". */
  message: string;
}

export interface SensorFrame {
  /** True only when calibrated AND fresh AND listeners active; caller may integrate. */
  active: boolean;
  /** Relative roll/pitch pose in the landscape screen frame (debug readout). */
  rollDeg: number;
  pitchDeg: number;
  /** Smoothed Motion-mode rates (deg/s), already sensitivity-scaled and clamped. */
  motionYawRateDegS: number;
  motionPitchRateDegS: number;
  /** Hybrid-mode fine delta to apply for this update step (already gained, filtered, clamped). */
  hybridYawDeltaDeg: number;
  hybridPitchDeltaDeg: number;
}

export interface SensorTuning {
  /** Motion sensitivity, clamped by implementation to 0.4..2.0. */
  motionSensitivity: number;
  /** Hybrid fine coefficient, clamped by implementation to 0.25..1.5. */
  hybridSensitivity: number;
}

export type CalibrationFailureReason =
  'not_enabled' | 'insufficient_samples' | 'unstable' | 'already_running' | 'error';

export interface CalibrationResult {
  ok: boolean;
  reason?: CalibrationFailureReason;
  /** Angular spread of collected samples in degrees (diagnostic, not raw sensor data). */
  spreadDeg?: number;
}

/** Initial/user-tunable control settings passed from app storage into the controller. */
export interface ControlTuning {
  aimMode: AimMode;
  fireMode: FireMode;
  touchSensitivity: number;
  motionSensitivity: number;
  hybridSensitivity: number;
}

export interface ControlSnapshot {
  aimMode: AimMode;
  fireMode: FireMode;
  yawDeg: number;
  pitchDeg: number;
  /** True when aim input is currently producing aim movement (contact for touch, active sensor, etc.). */
  aiming: boolean;
  /** Logical fire intent after all gating (phase, mode, sensor freshness, reticle validity). No shots exist in P0. */
  fireIntent: boolean;
  manualFireHeld: boolean;
  pointer: {
    pointerType: string;
    aimingContact: boolean;
    manualFireHeld: boolean;
    aimPointerId: number | null;
    firePointerId: number | null;
  };
  sensorStatus: SensorStatus;
  touchSensitivity: number;
  motionSensitivity: number;
  hybridSensitivity: number;
}
