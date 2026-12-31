import { describe, expect, it } from 'vitest';
import type { Quat } from '../../src/controls/sensor-math';
import {
  CALIBRATION_MAX_SPREAD_DEG,
  HYBRID_TUNING,
  MOTION_TUNING,
  averageQuats,
  calibrationFromSamples,
  hybridDelta,
  motionRates,
  quatAngleDeg,
  quatFromAxisAngle,
  quatFromDeviceOrientation,
  quatIdentity,
  quatMultiply,
  quatNormalize,
  quatToScreenAngles,
  relativePose,
  screenCorrectedQuat,
  smoothExponential,
} from '../../src/controls/sensor-math';

const DEG = Math.PI / 180;

function qz(deg: number): Quat {
  return quatFromAxisAngle(0, 0, 1, deg * DEG);
}

function qx(deg: number): Quat {
  return quatFromAxisAngle(1, 0, 0, deg * DEG);
}

function qy(deg: number): Quat {
  return quatFromAxisAngle(0, 1, 0, deg * DEG);
}

function expectQuatClose(actual: Quat | null, expected: Quat, digits = 6): void {
  expect(actual).not.toBeNull();
  if (!actual) return;
  expect(actual.x).toBeCloseTo(expected.x, digits);
  expect(actual.y).toBeCloseTo(expected.y, digits);
  expect(actual.z).toBeCloseTo(expected.z, digits);
  expect(actual.w).toBeCloseTo(expected.w, digits);
}

describe('quatFromDeviceOrientation', () => {
  it('returns identity for zero and for non-finite angles', () => {
    expectQuatClose(quatFromDeviceOrientation(0, 0, 0), quatIdentity());
    expectQuatClose(quatFromDeviceOrientation(Number.NaN, 0, 0), quatIdentity());
    expectQuatClose(quatFromDeviceOrientation(0, Number.POSITIVE_INFINITY, 0), quatIdentity());
    expectQuatClose(quatFromDeviceOrientation(0, 0, Number.NEGATIVE_INFINITY), quatIdentity());
  });

  it('maps each W3C axis to the expected known rotation', () => {
    expectQuatClose(quatFromDeviceOrientation(90, 0, 0), qz(90));
    expectQuatClose(quatFromDeviceOrientation(0, 90, 0), qx(90));
    expectQuatClose(quatFromDeviceOrientation(0, 0, 90), qy(90));
  });

  it('composes as Rz(alpha) Rx(beta) Ry(gamma) and stays normalized', () => {
    const actual = quatFromDeviceOrientation(30, 40, 50);
    const expected = quatMultiply(quatMultiply(qz(30), qx(40)), qy(50));
    expectQuatClose(actual, expected);
    expect(Math.hypot(actual.x, actual.y, actual.z, actual.w)).toBeCloseTo(1, 12);
  });

  it('handles negative angles and full turns', () => {
    expectQuatClose(quatFromDeviceOrientation(-90, 0, 0), qz(-90));
    expectQuatClose(quatFromDeviceOrientation(360, 0, 0), quatIdentity());
  });
});

describe('screenCorrectedQuat', () => {
  it('applies q * qz(-screenAngle) and rounds to the nearest 90 degrees', () => {
    expectQuatClose(screenCorrectedQuat(quatIdentity(), 0), quatIdentity());
    expectQuatClose(screenCorrectedQuat(quatIdentity(), 90), qz(-90));
    expectQuatClose(screenCorrectedQuat(quatIdentity(), 180), qz(-180));
    expectQuatClose(screenCorrectedQuat(quatIdentity(), 270), qz(-270));
    expectQuatClose(screenCorrectedQuat(quatIdentity(), 44), quatIdentity());
    expectQuatClose(screenCorrectedQuat(quatIdentity(), 45), qz(-90));
    expectQuatClose(screenCorrectedQuat(quatIdentity(), 359), quatIdentity());
    expectQuatClose(screenCorrectedQuat(quatIdentity(), Number.NaN), quatIdentity());
  });

  it('cancels a 90-degree device rotation when the screen angle is also 90', () => {
    const corrected = screenCorrectedQuat(qz(90), 90);
    expectQuatClose(corrected, quatIdentity());
    const pose = quatToScreenAngles(corrected);
    expect(pose.rollDeg).toBeCloseTo(0, 6);
    expect(pose.pitchDeg).toBeCloseTo(0, 6);
  });

  it('keeps a screen-plane roll consistent for all four screen angles', () => {
    const neutralDevice = qz(15);
    const sampleDevice = quatMultiply(neutralDevice, qz(20));
    for (const angle of [0, 90, 180, 270]) {
      const pose = relativePose(
        screenCorrectedQuat(neutralDevice, angle),
        screenCorrectedQuat(sampleDevice, angle),
      );
      expect(pose.rollDeg).toBeCloseTo(20, 6);
      expect(pose.pitchDeg).toBeCloseTo(0, 6);
    }
  });

  it('keeps a screen-horizontal pitch consistent for all four screen angles', () => {
    const neutralDevice = qz(15);
    for (const angle of [0, 90, 180, 270]) {
      const sampleDevice = quatMultiply(
        quatMultiply(neutralDevice, qz(-angle)),
        quatMultiply(qx(20), qz(angle)),
      );
      const pose = relativePose(
        screenCorrectedQuat(neutralDevice, angle),
        screenCorrectedQuat(sampleDevice, angle),
      );
      expect(pose.rollDeg).toBeCloseTo(0, 6);
      expect(pose.pitchDeg).toBeCloseTo(20, 6);
    }
  });

  it('returns identity for invalid quaternions', () => {
    expectQuatClose(screenCorrectedQuat({ x: 0, y: 0, z: 0, w: 0 }, 90), quatIdentity());
    expectQuatClose(screenCorrectedQuat({ x: Number.NaN, y: 0, z: 0, w: 1 }, 90), quatIdentity());
  });
});

describe('relativePose', () => {
  it('returns zero for identical neutral and sample', () => {
    const pose = relativePose(qz(23), qz(23));
    expect(pose.rollDeg).toBeCloseTo(0, 9);
    expect(pose.pitchDeg).toBeCloseTo(0, 9);
  });

  it('recovers a pure roll about screen Z with the documented sign', () => {
    expect(relativePose(quatIdentity(), qz(30)).rollDeg).toBeCloseTo(30, 6);
    expect(relativePose(quatIdentity(), qz(30)).pitchDeg).toBeCloseTo(0, 6);
    expect(relativePose(quatIdentity(), qz(-30)).rollDeg).toBeCloseTo(-30, 6);
  });

  it('recovers a pure pitch about screen X with the documented sign', () => {
    expect(relativePose(quatIdentity(), qx(20)).pitchDeg).toBeCloseTo(20, 6);
    expect(relativePose(quatIdentity(), qx(20)).rollDeg).toBeCloseTo(0, 6);
    expect(relativePose(quatIdentity(), qx(-20)).pitchDeg).toBeCloseTo(-20, 6);
  });

  it('recovers composed ZXY roll and pitch', () => {
    const sample = quatMultiply(qz(30), qx(20));
    const pose = relativePose(quatIdentity(), sample);
    expect(pose.rollDeg).toBeCloseTo(30, 6);
    expect(pose.pitchDeg).toBeCloseTo(20, 6);
  });

  it('is linear for small angles and tolerant of unnormalized input', () => {
    expect(relativePose(quatIdentity(), qz(0.1)).rollDeg).toBeCloseTo(0.1, 6);
    expect(relativePose(quatIdentity(), qx(0.1)).pitchDeg).toBeCloseTo(0.1, 6);
    const scaled = { x: qz(30).x * 4, y: 0, z: qz(30).z * 4, w: qz(30).w * 4 };
    expect(relativePose(quatIdentity(), scaled).rollDeg).toBeCloseTo(30, 6);
  });

  it('keeps angles finite and bounded for invalid or extreme input', () => {
    const invalid = relativePose({ x: Number.NaN, y: 0, z: 0, w: 1 }, qz(10));
    expect(Number.isFinite(invalid.rollDeg)).toBe(true);
    expect(Number.isFinite(invalid.pitchDeg)).toBe(true);
    const extreme = relativePose(quatIdentity(), qx(100));
    expect(Number.isFinite(extreme.pitchDeg)).toBe(true);
    expect(Math.abs(extreme.pitchDeg)).toBeLessThanOrEqual(90);
  });

  it('reports roll 0 at the pitch gimbal lock', () => {
    const pose = relativePose(quatIdentity(), quatMultiply(qz(30), qx(90)));
    expect(pose.pitchDeg).toBeCloseTo(90, 5);
    expect(pose.rollDeg).toBeCloseTo(0, 5);
  });
});

describe('motionRates', () => {
  it('is zero at exactly the deadzone and non-finite input', () => {
    expect(motionRates({ rollDeg: 3, pitchDeg: -3 }, 1)).toEqual({
      yawRateDegS: 0,
      pitchRateDegS: 0,
    });
    expect(motionRates({ rollDeg: Number.NaN, pitchDeg: 10 }, 1)).toEqual({
      yawRateDegS: 0,
      pitchRateDegS: 0,
    });
  });

  it('produces a small positive rate just above the deadzone', () => {
    const rates = motionRates({ rollDeg: 3.1, pitchDeg: 0 }, 1);
    expect(rates.yawRateDegS).toBeGreaterThan(0);
    expect(rates.yawRateDegS).toBeLessThan(1);
  });

  it('reaches the documented rates at max tilt', () => {
    const rates = motionRates({ rollDeg: 25, pitchDeg: 25 }, 1);
    expect(rates.yawRateDegS).toBeCloseTo(160, 6);
    expect(rates.pitchRateDegS).toBeCloseTo(110, 6);
  });

  it('clamps beyond max tilt and applies the t^1.5 curve', () => {
    const clipped = motionRates({ rollDeg: 40, pitchDeg: -40 }, 1);
    expect(clipped.yawRateDegS).toBeCloseTo(160, 6);
    expect(clipped.pitchRateDegS).toBeCloseTo(-110, 6);
    const half = motionRates({ rollDeg: 14, pitchDeg: 0 }, 1);
    expect(half.yawRateDegS).toBeCloseTo(160 * Math.pow(0.5, 1.5), 6);
  });

  it('clamps sensitivity to 0.4..2.0 and clamps final rates', () => {
    const low = motionRates({ rollDeg: 25, pitchDeg: 25 }, 0.01);
    expect(low.yawRateDegS).toBeCloseTo(64, 6);
    expect(low.pitchRateDegS).toBeCloseTo(44, 6);
    const high = motionRates({ rollDeg: 25, pitchDeg: 25 }, 99);
    expect(high.yawRateDegS).toBeCloseTo(MOTION_TUNING.maxYawRateDegS, 6);
    expect(high.pitchRateDegS).toBeCloseTo(MOTION_TUNING.maxPitchRateDegS, 6);
    const nonFinite = motionRates({ rollDeg: 25, pitchDeg: 25 }, Number.NaN);
    expect(nonFinite.yawRateDegS).toBeCloseTo(160, 6);
    expect(nonFinite.pitchRateDegS).toBeCloseTo(110, 6);
  });

  it('is sign-symmetric and supports sensitivity 2.0 before the final clamp', () => {
    const positive = motionRates({ rollDeg: 25, pitchDeg: 25 }, 2);
    expect(positive.yawRateDegS).toBeCloseTo(240, 6);
    expect(positive.pitchRateDegS).toBeCloseTo(150, 6);
    const negative = motionRates({ rollDeg: -25, pitchDeg: -25 }, 1);
    expect(negative.yawRateDegS).toBeCloseTo(-160, 6);
    expect(negative.pitchRateDegS).toBeCloseTo(-110, 6);
  });
});

describe('smoothExponential', () => {
  it('returns prev for zero, negative, or non-finite dt', () => {
    expect(smoothExponential(5, 100, 0, 0.07)).toBe(5);
    expect(smoothExponential(5, 100, -1, 0.07)).toBe(5);
    expect(smoothExponential(5, 100, Number.NaN, 0.07)).toBe(5);
    expect(smoothExponential(5, 100, Number.POSITIVE_INFINITY, 0.07)).toBe(5);
  });

  it('returns the target for a non-positive time constant', () => {
    expect(smoothExponential(5, 100, 0.016, 0)).toBe(100);
    expect(smoothExponential(5, 100, 0.016, -1)).toBe(100);
  });

  it('uses the exponential response and converges', () => {
    const value = smoothExponential(0, 100, 0.07, 0.07);
    expect(value).toBeCloseTo(100 * (1 - Math.exp(-1)), 9);
    let current = 0;
    for (let i = 0; i < 100; i += 1) current = smoothExponential(current, 100, 0.016, 0.07);
    expect(current).toBeCloseTo(100, 6);
  });

  it('does not propagate non-finite values', () => {
    expect(smoothExponential(Number.NaN, 100, 0.016, 0.07)).toBe(100);
    expect(smoothExponential(5, Number.NaN, 0.016, 0.07)).toBe(5);
  });
});

describe('averageQuats', () => {
  it('returns null for empty or invalid input', () => {
    expect(averageQuats([])).toBeNull();
    expect(averageQuats([{ x: Number.NaN, y: 0, z: 0, w: 1 }])).toBeNull();
    expect(averageQuats([{ x: 0, y: 0, z: 0, w: 0 }])).toBeNull();
  });

  it('returns the same quaternion for a single sample', () => {
    expectQuatClose(averageQuats([qz(30)]), qz(30));
  });

  it('handles quaternion double cover', () => {
    const sample = qz(30);
    const negated = { x: -sample.x, y: -sample.y, z: -sample.z, w: -sample.w };
    expectQuatClose(averageQuats([sample, negated]), sample);
  });

  it('averages nearby samples toward their midpoint', () => {
    const mean = averageQuats([qz(10), qz(20)]);
    expectQuatClose(mean, qz(15), 5);
    expect(quatAngleDeg(mean ?? quatIdentity(), qz(15))).toBeLessThan(1e-6);
  });

  it('normalizes unnormalized samples', () => {
    const scaled = qz(45);
    const mean = averageQuats([
      { x: scaled.x * 3, y: scaled.y * 3, z: scaled.z * 3, w: scaled.w * 3 },
      { x: scaled.x * 5, y: scaled.y * 5, z: scaled.z * 5, w: scaled.w * 5 },
    ]);
    expectQuatClose(mean, scaled);
  });
});

describe('calibrationFromSamples', () => {
  it('rejects insufficient valid samples', () => {
    expect(calibrationFromSamples([])).toEqual({
      ok: false,
      neutral: null,
      spreadDeg: 0,
      reason: 'insufficient_samples',
    });
    const four = [qx(0), qx(1), qx(2), qx(3)];
    expect(calibrationFromSamples(four).reason).toBe('insufficient_samples');
    const invalidSample = { x: Number.NaN, y: 0, z: 0, w: 1 };
    expect(calibrationFromSamples([qx(0), qx(1), qx(2), qx(3), invalidSample]).reason).toBe(
      'insufficient_samples',
    );
  });

  it('accepts five stable samples and returns their mean', () => {
    const result = calibrationFromSamples([qz(-2), qz(-1), qz(0), qz(1), qz(2)]);
    expect(result.ok).toBe(true);
    expect(result.reason).toBeUndefined();
    expect(result.spreadDeg).toBeLessThanOrEqual(2);
    expectQuatClose(result.neutral, quatIdentity(), 5);
  });

  it('honors a custom minimum sample count', () => {
    const result = calibrationFromSamples([qz(0), qz(1), qz(2)], 3);
    expect(result.ok).toBe(true);
    expect(result.spreadDeg).toBeLessThanOrEqual(2);
  });

  it('rejects unstable samples with spread above the documented limit', () => {
    const result = calibrationFromSamples([qx(-9), qx(0), qx(0), qx(0), qx(9)]);
    expect(result.ok).toBe(false);
    expect(result.neutral).toBeNull();
    expect(result.reason).toBe('unstable');
    expect(result.spreadDeg).toBeGreaterThan(CALIBRATION_MAX_SPREAD_DEG);
  });

  it('accepts a spread exactly at the documented limit', () => {
    const result = calibrationFromSamples([qx(-8), qx(0), qx(0), qx(0), qx(8)]);
    expect(result.ok).toBe(true);
    expect(result.spreadDeg).toBeCloseTo(8, 5);
  });

  it('uses a default minimum for non-finite minSamples', () => {
    expect(calibrationFromSamples([qz(0), qz(1)], Number.NaN).reason).toBe('insufficient_samples');
    expect(calibrationFromSamples([qz(0), qz(1), qz(2), qz(3), qz(4)], Number.NaN).ok).toBe(true);
  });
});

describe('hybridDelta', () => {
  it('suppresses identical, invalid, zero-dt, and over-dt samples', () => {
    expect(hybridDelta(qx(10), qx(10), 0.016, 0.75).suppressed).toBe(true);
    expect(hybridDelta(qx(10), qx(9), 0.016, 0.75).yawDeltaDeg).toBe(0);
    expect(hybridDelta(qx(10), qx(9), 0, 0.75).suppressed).toBe(true);
    expect(hybridDelta(qx(10), qx(9), -0.01, 0.75).suppressed).toBe(true);
    expect(hybridDelta(qx(10), qx(9), 0.051, 0.75).suppressed).toBe(true);
    expect(hybridDelta(qx(10), qx(9), Number.NaN, 0.75).suppressed).toBe(true);
    expect(
      hybridDelta({ x: Number.NaN, y: 0, z: 0, w: 1 }, quatIdentity(), 0.016, 0.75).suppressed,
    ).toBe(true);
    expect(hybridDelta(quatIdentity(), { x: 0, y: 0, z: 0, w: 0 }, 0.016, 0.75).suppressed).toBe(
      true,
    );
  });

  it('suppresses rates below the 0.6 deg/s jitter threshold', () => {
    const result = hybridDelta(qx(0.005), quatIdentity(), 0.02, 0.75);
    expect(result.suppressed).toBe(true);
    expect(result.yawDeltaDeg).toBe(0);
    expect(result.pitchDeltaDeg).toBe(0);
  });

  it('applies the default gain and clamps one sample to 10 degrees', () => {
    const small = hybridDelta(qx(1), quatIdentity(), 0.02, 0.75);
    expect(small.suppressed).toBe(false);
    expect(small.pitchDeltaDeg).toBeCloseTo(0.75, 5);
    const large = hybridDelta(qx(20), quatIdentity(), 0.02, 0.75);
    expect(large.pitchDeltaDeg).toBeCloseTo(HYBRID_TUNING.maxSampleDeltaDeg, 6);
    const roll = hybridDelta(qz(20), quatIdentity(), 0.02, 0.75);
    expect(roll.yawDeltaDeg).toBeCloseTo(HYBRID_TUNING.maxSampleDeltaDeg, 6);
    expect(roll.pitchDeltaDeg).toBeCloseTo(0, 6);
  });

  it('clamps gain to 0.25..1.5 and defaults non-finite gain to 0.75', () => {
    expect(hybridDelta(qx(1), quatIdentity(), 0.02, 0.01).pitchDeltaDeg).toBeCloseTo(0.25, 5);
    expect(hybridDelta(qx(1), quatIdentity(), 0.02, 99).pitchDeltaDeg).toBeCloseTo(1.5, 5);
    expect(hybridDelta(qx(1), quatIdentity(), 0.02, Number.NaN).pitchDeltaDeg).toBeCloseTo(0.75, 5);
  });

  it('is insensitive to quaternion double cover', () => {
    const latest = qx(5);
    const negated = { x: -latest.x, y: -latest.y, z: -latest.z, w: -latest.w };
    const a = hybridDelta(latest, quatIdentity(), 0.02, 0.75);
    const b = hybridDelta(negated, quatIdentity(), 0.02, 0.75);
    expect(a.suppressed).toBe(false);
    expect(b.pitchDeltaDeg).toBeCloseTo(a.pitchDeltaDeg, 9);
  });
});

describe('quat helpers', () => {
  it('normalizes and rejects zero-length quaternions', () => {
    expect(quatNormalize(quatIdentity())).toEqual(quatIdentity());
    expect(quatNormalize({ x: 0, y: 0, z: 0, w: 0 })).toBeNull();
  });

  it('measures the shortest angular distance', () => {
    expect(quatAngleDeg(quatIdentity(), qz(90))).toBeCloseTo(90, 6);
    expect(quatAngleDeg(quatIdentity(), qz(-90))).toBeCloseTo(90, 6);
    expect(quatAngleDeg(qz(90), qz(-90))).toBeCloseTo(180, 6);
  });
});
