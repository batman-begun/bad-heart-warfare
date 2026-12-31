import { describe, expect, it } from 'vitest';
import {
  PITCH_MAX_DEG,
  PITCH_MIN_DEG,
  applyAimDelta,
  clampAimDelta,
  clampPitchDeg,
  wrapYawDeg,
} from '../../src/controls/aim';

describe('shared aim math', () => {
  it('wraps yaw into [0, 360)', () => {
    expect(wrapYawDeg(0)).toBe(0);
    expect(wrapYawDeg(360)).toBe(0);
    expect(wrapYawDeg(-10)).toBe(350);
    expect(wrapYawDeg(725)).toBe(5);
    expect(wrapYawDeg(Number.NaN)).toBe(0);
  });

  it('clamps pitch to the arena limits', () => {
    expect(clampPitchDeg(10)).toBe(10);
    expect(clampPitchDeg(-200)).toBe(PITCH_MIN_DEG);
    expect(clampPitchDeg(200)).toBe(PITCH_MAX_DEG);
    expect(clampPitchDeg(Number.POSITIVE_INFINITY)).toBe(0);
  });

  it('clamps aim delta per axis and rejects non-finite values', () => {
    expect(clampAimDelta({ yawDeltaDeg: 80, pitchDeltaDeg: -90 }, 45)).toEqual({
      yawDeltaDeg: 45,
      pitchDeltaDeg: -45,
    });
    expect(clampAimDelta({ yawDeltaDeg: Number.NaN, pitchDeltaDeg: 2 })).toEqual({
      yawDeltaDeg: 0,
      pitchDeltaDeg: 2,
    });
  });

  it('applies delta with wrapping and pitch clamping', () => {
    expect(applyAimDelta(350, 0, { yawDeltaDeg: 20, pitchDeltaDeg: 90 })).toEqual({
      yawDeg: 10,
      pitchDeg: PITCH_MAX_DEG,
    });
    expect(applyAimDelta(5, 0, { yawDeltaDeg: -20, pitchDeltaDeg: -90 })).toEqual({
      yawDeg: 345,
      pitchDeg: PITCH_MIN_DEG,
    });
  });
});
