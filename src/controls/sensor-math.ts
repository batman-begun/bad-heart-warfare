import type { AimDelta } from './types';

/**
 * P0 WP2 contract — sensor math (quaternions, screen orientation, calibration, motion + hybrid).
 * Replace this stub with the real implementation; keep exported names/signatures stable.
 */
export interface Quat {
  x: number;
  y: number;
  z: number;
  w: number;
}

export interface RelativePose {
  rollDeg: number;
  pitchDeg: number;
}

export interface MotionRates {
  yawRateDegS: number;
  pitchRateDegS: number;
}

export const MOTION_TUNING = {
  deadzoneDeg: 3,
  maxTiltDeg: 25,
  yawRateAtMaxTiltDegS: 160,
  pitchRateAtMaxTiltDegS: 110,
  smoothingTauS: 0.07,
  motionSensitivityMin: 0.4,
  motionSensitivityMax: 2.0,
  maxYawRateDegS: 240,
  maxPitchRateDegS: 150,
} as const;

export const HYBRID_TUNING = {
  defaultGain: 0.75,
  minGain: 0.25,
  maxGain: 1.5,
  minRateDegS: 0.6,
  lowpassTauS: 0.035,
  maxSampleDeltaDeg: 10,
  maxSampleDtS: 0.05,
} as const;

export function quatFromDeviceOrientation(_alphaDeg: number, _betaDeg: number, _gammaDeg: number): Quat {
  return { x: 0, y: 0, z: 0, w: 1 };
}

export function screenCorrectedQuat(q: Quat, _screenAngleDeg: number): Quat {
  return q;
}

export function relativePose(_qNeutral: Quat, _qSample: Quat): RelativePose {
  return { rollDeg: 0, pitchDeg: 0 };
}

export function motionRates(_pose: RelativePose, _motionSensitivity: number): MotionRates {
  return { yawRateDegS: 0, pitchRateDegS: 0 };
}

export function smoothExponential(prev: number, target: number, dtS: number, tauS: number): number {
  if (tauS <= 0) return target;
  const alpha = 1 - Math.exp(-Math.max(0, dtS) / tauS);
  return prev + (target - prev) * alpha;
}

export function averageQuats(_samples: Quat[]): Quat | null {
  return null;
}

export interface CalibrationComputation {
  ok: boolean;
  neutral: Quat | null;
  spreadDeg: number;
  reason?: 'insufficient_samples' | 'unstable';
}

export function calibrationFromSamples(_samples: Quat[], _minSamples = 5): CalibrationComputation {
  return { ok: false, neutral: null, spreadDeg: 0, reason: 'insufficient_samples' };
}

export function hybridDelta(
  _latest: Quat,
  _previous: Quat,
  _dtS: number,
  _hybridSensitivity: number,
): AimDelta & { suppressed: boolean } {
  return { yawDeltaDeg: 0, pitchDeltaDeg: 0, suppressed: true };
}
