import type { AimDelta } from './types';

/**
 * P0 WP2 — pure sensor math (quaternions, screen orientation, calibration, motion + hybrid).
 *
 * Coordinate conventions
 * ----------------------
 * Device frame (W3C DeviceOrientation): +X right along the device, +Y toward the top of the
 * device, +Z out of the screen toward the viewer. The W3C alpha/beta/gamma angles describe the
 * intrinsic Z-X'-Y'' rotation `Rz(alpha) * Rx(beta) * Ry(gamma)` from the device frame to the
 * Earth frame, so the device-to-Earth quaternion is `qz(alpha) * qx(beta) * qy(gamma)`.
 *
 * Screen frame: +X right across the current landscape view, +Y up the current view, +Z out of
 * the screen. `screen.orientation.angle` (theta) is the clockwise content rotation relative to
 * the device's natural orientation, so the screen frame is the device frame rotated by
 * `-theta` about device +Z. A device-to-Earth quaternion `q` is therefore expressed in the
 * screen frame as `q_screen = q * qz(-theta)` (right-multiply, matching the common
 * `setFromAxisAngle(z, -orient)` correction). This keeps roll about screen +Z and pitch about
 * screen +X consistent for 0/90/180/270 degree screen angles.
 *
 * Relative pose: `q_rel = conjugate(qNeutral) * qSample` is expressed in the neutral screen
 * frame. It is decomposed as intrinsic Z-X'-Y'' Tait-Bryan angles: roll about screen +Z, then
 * pitch about the intermediate screen +X. Positive roll is a right-handed rotation about +Z
 * (viewed from the front the device turns counter-clockwise; its right edge rises when flat).
 * Positive pitch is a right-handed rotation about +X (the device's top edge rises toward the
 * screen normal when flat). Positive yaw rate therefore turns the view right and positive
 * pitch rate looks up, matching the touch mapping.
 *
 * These are mathematical models with synthetic unit fixtures. Real-device axis/sign accuracy
 * requires physical Android/iOS UAT and is NOT claimed here.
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

/** Calibration rejects samples whose maximum angular deviation from the mean exceeds this. */
export const CALIBRATION_MAX_SPREAD_DEG = 8;

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;
const NORMALIZE_EPSILON = 1e-12;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function finite(value: number): boolean {
  return typeof value === 'number' && Number.isFinite(value);
}

export function quatIdentity(): Quat {
  return { x: 0, y: 0, z: 0, w: 1 };
}

/** Prefer the w >= 0 representative so equivalent rotations compare equal (double cover). */
function canonicalizeQuat(q: Quat): Quat {
  return q.w < 0 ? { x: -q.x, y: -q.y, z: -q.z, w: -q.w } : q;
}

/** Returns a unit quaternion, or null for non-finite / zero-length input. */
export function quatNormalize(q: Quat): Quat | null {
  if (!finite(q.x) || !finite(q.y) || !finite(q.z) || !finite(q.w)) return null;
  const length = Math.hypot(q.x, q.y, q.z, q.w);
  if (!finite(length) || length < NORMALIZE_EPSILON) return null;
  return { x: q.x / length, y: q.y / length, z: q.z / length, w: q.w / length };
}

export function quatConjugate(q: Quat): Quat {
  return { x: -q.x, y: -q.y, z: -q.z, w: q.w };
}

export function quatMultiply(a: Quat, b: Quat): Quat {
  return {
    x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
    y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
    z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
    w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
  };
}

export function quatDot(a: Quat, b: Quat): number {
  return a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w;
}

export function quatFromAxisAngle(
  axisX: number,
  axisY: number,
  axisZ: number,
  angleRad: number,
): Quat {
  if (!finite(axisX) || !finite(axisY) || !finite(axisZ) || !finite(angleRad))
    return quatIdentity();
  const axisLength = Math.hypot(axisX, axisY, axisZ);
  if (axisLength < NORMALIZE_EPSILON) return quatIdentity();
  const half = angleRad / 2;
  const sinHalf = Math.sin(half) / axisLength;
  return { x: axisX * sinHalf, y: axisY * sinHalf, z: axisZ * sinHalf, w: Math.cos(half) };
}

/** Shortest angular distance between two unit quaternions, in degrees. */
export function quatAngleDeg(a: Quat, b: Quat): number {
  const na = quatNormalize(a);
  const nb = quatNormalize(b);
  if (!na || !nb) return 0;
  const dot = clamp(Math.abs(quatDot(na, nb)), 0, 1);
  return 2 * Math.acos(dot) * RAD_TO_DEG;
}

/**
 * W3C intrinsic Z-X'-Y'' rotation: `Rz(alpha) * Rx(beta) * Ry(gamma)`.
 * Non-finite inputs defensively return identity; callers reject invalid events first.
 */
export function quatFromDeviceOrientation(
  alphaDeg: number,
  betaDeg: number,
  gammaDeg: number,
): Quat {
  if (!finite(alphaDeg) || !finite(betaDeg) || !finite(gammaDeg)) return quatIdentity();
  const qz = quatFromAxisAngle(0, 0, 1, alphaDeg * DEG_TO_RAD);
  const qx = quatFromAxisAngle(1, 0, 0, betaDeg * DEG_TO_RAD);
  const qy = quatFromAxisAngle(0, 1, 0, gammaDeg * DEG_TO_RAD);
  const normalized = quatNormalize(quatMultiply(quatMultiply(qz, qx), qy));
  return normalized ? canonicalizeQuat(normalized) : quatIdentity();
}

function nearestRightAngle(angleDeg: number): number {
  if (!finite(angleDeg)) return 0;
  const rounded = Math.round(angleDeg / 90) * 90;
  return ((rounded % 360) + 360) % 360;
}

/**
 * Express a device-to-Earth quaternion in the landscape screen frame:
 * `q_screen = q_device * qz(-screenAngle)`. The angle is rounded to the nearest 90 degrees.
 * Invalid input returns identity.
 */
export function screenCorrectedQuat(q: Quat, screenAngleDeg: number): Quat {
  const normalized = quatNormalize(q);
  if (!normalized) return quatIdentity();
  const angle = nearestRightAngle(screenAngleDeg);
  if (angle === 0) return normalized;
  const correction = quatFromAxisAngle(0, 0, 1, -angle * DEG_TO_RAD);
  return quatNormalize(quatMultiply(normalized, correction)) ?? quatIdentity();
}

/** Relative rotation expressed in the neutral screen frame: `conjugate(qNeutral) * qSample`. */
export function relativeQuat(qNeutral: Quat, qSample: Quat): Quat {
  const neutral = quatNormalize(qNeutral);
  const sample = quatNormalize(qSample);
  if (!neutral || !sample) return quatIdentity();
  return quatNormalize(quatMultiply(quatConjugate(neutral), sample)) ?? quatIdentity();
}

/**
 * Extract intrinsic Z-X'-Y'' screen angles from a relative quaternion.
 * roll = atan2(2(wz - xy), 1 - 2(x^2 + z^2)); pitch = asin(2(wx + yz)).
 * At the pitch gimbal lock (|pitch| = 90 deg) roll is reported as 0.
 */
export function quatToScreenAngles(q: Quat): RelativePose {
  const normalized = quatNormalize(q);
  if (!normalized) return { rollDeg: 0, pitchDeg: 0 };
  const { x, y, z, w } = normalized;
  const pitchRad = Math.asin(clamp(2 * (w * x + y * z), -1, 1));
  const rollNumerator = 2 * (w * z - x * y);
  const rollDenominator = 1 - 2 * (x * x + z * z);
  const rollRad =
    Math.hypot(rollNumerator, rollDenominator) < 1e-9
      ? 0
      : Math.atan2(rollNumerator, rollDenominator);
  return {
    rollDeg: clamp(rollRad * RAD_TO_DEG, -180, 180),
    pitchDeg: clamp(pitchRad * RAD_TO_DEG, -90, 90),
  };
}

export function relativePose(qNeutral: Quat, qSample: Quat): RelativePose {
  return quatToScreenAngles(relativeQuat(qNeutral, qSample));
}

function axisRate(absAngleDeg: number, maxRateDegS: number, sensitivity: number): number {
  const span = MOTION_TUNING.maxTiltDeg - MOTION_TUNING.deadzoneDeg;
  const t = clamp((absAngleDeg - MOTION_TUNING.deadzoneDeg) / span, 0, 1);
  if (t <= 0) return 0;
  return maxRateDegS * Math.pow(t, 1.5) * sensitivity;
}

/**
 * Motion rate mapping: 3 deg deadzone, 25 deg full tilt, `t^1.5`, sensitivity 0.4..2.0,
 * final clamp +/-240 yaw and +/-150 pitch deg/s. Non-finite input yields zero rates.
 */
export function motionRates(pose: RelativePose, motionSensitivity: number): MotionRates {
  if (!finite(pose.rollDeg) || !finite(pose.pitchDeg)) {
    return { yawRateDegS: 0, pitchRateDegS: 0 };
  }
  const sensitivity = finite(motionSensitivity)
    ? clamp(
        motionSensitivity,
        MOTION_TUNING.motionSensitivityMin,
        MOTION_TUNING.motionSensitivityMax,
      )
    : 1;
  const yaw = clamp(
    axisRate(Math.abs(pose.rollDeg), MOTION_TUNING.yawRateAtMaxTiltDegS, sensitivity) *
      Math.sign(pose.rollDeg),
    -MOTION_TUNING.maxYawRateDegS,
    MOTION_TUNING.maxYawRateDegS,
  );
  const pitch = clamp(
    axisRate(Math.abs(pose.pitchDeg), MOTION_TUNING.pitchRateAtMaxTiltDegS, sensitivity) *
      Math.sign(pose.pitchDeg),
    -MOTION_TUNING.maxPitchRateDegS,
    MOTION_TUNING.maxPitchRateDegS,
  );
  return {
    yawRateDegS: yaw === 0 ? 0 : yaw,
    pitchRateDegS: pitch === 0 ? 0 : pitch,
  };
}

/** Exponential smoothing. Non-finite or negative dt returns prev; dt = 0 returns prev. */
export function smoothExponential(prev: number, target: number, dtS: number, tauS: number): number {
  if (!finite(dtS) || dtS <= 0) return prev;
  if (!finite(prev)) return finite(target) ? target : 0;
  if (!finite(target)) return prev;
  if (!finite(tauS) || tauS <= 0) return target;
  const alpha = 1 - Math.exp(-dtS / tauS);
  return prev + (target - prev) * alpha;
}

/**
 * Sign-aligned normalized mean. Returns null for an empty list, non-finite input,
 * zero-length quaternions, or a degenerate (cancelling) sum.
 */
export function averageQuats(samples: Quat[]): Quat | null {
  if (!Array.isArray(samples) || samples.length === 0) return null;
  let reference: Quat | null = null;
  let x = 0;
  let y = 0;
  let z = 0;
  let w = 0;
  for (const sample of samples) {
    const normalized = quatNormalize(sample);
    if (!normalized) return null;
    if (!reference) {
      reference = normalized;
      x = normalized.x;
      y = normalized.y;
      z = normalized.z;
      w = normalized.w;
      continue;
    }
    const sign = quatDot(reference, normalized) < 0 ? -1 : 1;
    x += normalized.x * sign;
    y += normalized.y * sign;
    z += normalized.z * sign;
    w += normalized.w * sign;
  }
  return quatNormalize({ x, y, z, w });
}

export interface CalibrationComputation {
  ok: boolean;
  neutral: Quat | null;
  spreadDeg: number;
  reason?: 'insufficient_samples' | 'unstable';
}

/**
 * Compute a neutral quaternion from stable samples. `spreadDeg` is the maximum angular
 * deviation of any valid sample from the mean. Rejects fewer than `minSamples` valid
 * samples and spreads above `CALIBRATION_MAX_SPREAD_DEG`.
 */
export function calibrationFromSamples(samples: Quat[], minSamples = 5): CalibrationComputation {
  const required = finite(minSamples) ? Math.max(1, Math.floor(minSamples)) : 5;
  const valid: Quat[] = [];
  for (const sample of Array.isArray(samples) ? samples : []) {
    const normalized = quatNormalize(sample);
    if (normalized) valid.push(normalized);
  }
  const neutral = valid.length > 0 ? averageQuats(valid) : null;
  let spreadDeg = 0;
  if (neutral) {
    for (const sample of valid) {
      spreadDeg = Math.max(spreadDeg, quatAngleDeg(sample, neutral));
    }
  }
  if (!finite(spreadDeg)) spreadDeg = 0;
  if (valid.length < required) {
    return { ok: false, neutral: null, spreadDeg, reason: 'insufficient_samples' };
  }
  if (!neutral) {
    return { ok: false, neutral: null, spreadDeg: 0, reason: 'unstable' };
  }
  if (spreadDeg > CALIBRATION_MAX_SPREAD_DEG) {
    return { ok: false, neutral: null, spreadDeg, reason: 'unstable' };
  }
  return { ok: true, neutral, spreadDeg };
}

/**
 * Fine Hybrid aim delta between successive screen-corrected quaternions.
 * The 35 ms lowpass is applied statefully by the adapter, not here. Rejects invalid
 * quaternions, non-positive dt, and dt above 50 ms. Deltas below 0.6 deg/s are
 * suppressed. The gain is clamped to 0.25..1.5 (default 0.75) and the result is
 * clamped to +/-10 deg per sample.
 */
export function hybridDelta(
  latest: Quat,
  previous: Quat,
  dtS: number,
  hybridSensitivity: number,
): AimDelta & { suppressed: boolean } {
  const suppressed = { yawDeltaDeg: 0, pitchDeltaDeg: 0, suppressed: true };
  if (!finite(dtS) || dtS <= 0 || dtS > HYBRID_TUNING.maxSampleDtS) return suppressed;
  const latestNormalized = quatNormalize(latest);
  const previousNormalized = quatNormalize(previous);
  if (!latestNormalized || !previousNormalized) return suppressed;
  const delta = relativePose(previousNormalized, latestNormalized);
  if (!finite(delta.rollDeg) || !finite(delta.pitchDeg)) return suppressed;
  const rate = Math.max(Math.abs(delta.rollDeg), Math.abs(delta.pitchDeg)) / dtS;
  if (!finite(rate) || rate < HYBRID_TUNING.minRateDegS) return suppressed;
  const gain = finite(hybridSensitivity)
    ? clamp(hybridSensitivity, HYBRID_TUNING.minGain, HYBRID_TUNING.maxGain)
    : HYBRID_TUNING.defaultGain;
  return {
    yawDeltaDeg: clamp(
      delta.rollDeg * gain,
      -HYBRID_TUNING.maxSampleDeltaDeg,
      HYBRID_TUNING.maxSampleDeltaDeg,
    ),
    pitchDeltaDeg: clamp(
      delta.pitchDeg * gain,
      -HYBRID_TUNING.maxSampleDeltaDeg,
      HYBRID_TUNING.maxSampleDeltaDeg,
    ),
    suppressed: false,
  };
}
