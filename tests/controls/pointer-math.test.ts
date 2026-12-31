import { describe, expect, it } from 'vitest';
import {
  TOUCH_PITCH_DEG_PER_SHORT_SIDE,
  TOUCH_SENSITIVITY_DEFAULT,
  TOUCH_SENSITIVITY_MAX,
  TOUCH_SENSITIVITY_MIN,
  TOUCH_YAW_DEG_PER_SHORT_SIDE,
  clampPointerFrameDelta,
  clampPitchDeg,
  clampTouchSensitivity,
  mapDragToAim,
  wrapYawDeg,
} from '../../src/controls/pointer-math';

describe('touch sensitivity', () => {
  it('exposes the documented constants', () => {
    expect(TOUCH_YAW_DEG_PER_SHORT_SIDE).toBe(165);
    expect(TOUCH_PITCH_DEG_PER_SHORT_SIDE).toBe(105);
    expect(TOUCH_SENSITIVITY_MIN).toBe(0.4);
    expect(TOUCH_SENSITIVITY_MAX).toBe(2.5);
    expect(TOUCH_SENSITIVITY_DEFAULT).toBe(1);
  });

  it('clamps sensitivity to 0.4..2.5 and defaults non-finite values to 1.0', () => {
    expect(clampTouchSensitivity(1)).toBe(1);
    expect(clampTouchSensitivity(0.4)).toBe(0.4);
    expect(clampTouchSensitivity(2.5)).toBe(2.5);
    expect(clampTouchSensitivity(0)).toBe(0.4);
    expect(clampTouchSensitivity(-3)).toBe(0.4);
    expect(clampTouchSensitivity(10)).toBe(2.5);
    expect(clampTouchSensitivity(Number.NaN)).toBe(1);
    expect(clampTouchSensitivity(Number.POSITIVE_INFINITY)).toBe(1);
    expect(clampTouchSensitivity(Number.NEGATIVE_INFINITY)).toBe(1);
  });
});

describe('mapDragToAim', () => {
  it('maps a right drag to positive yaw and an up drag to positive pitch', () => {
    expect(mapDragToAim(40, 0, 400, 1)).toEqual({
      yawDeltaDeg: 16.5,
      pitchDeltaDeg: 0,
    });
    expect(mapDragToAim(0, -40, 400, 1)).toEqual({
      yawDeltaDeg: 0,
      pitchDeltaDeg: 10.5,
    });
    // Dragging down looks down.
    expect(mapDragToAim(0, 40, 400, 1).pitchDeltaDeg).toBeCloseTo(-10.5, 10);
    // Dragging left turns left.
    expect(mapDragToAim(-40, 0, 400, 1).yawDeltaDeg).toBeCloseTo(-16.5, 10);
  });

  it('normalizes drags by the short side of the viewport', () => {
    // Same fraction of the short side -> same angular delta.
    expect(mapDragToAim(200, 0, 400, 1).yawDeltaDeg).toBeCloseTo(82.5, 10);
    expect(mapDragToAim(100, 0, 200, 1).yawDeltaDeg).toBeCloseTo(82.5, 10);

    // Halving the short side doubles the angular delta for the same pixel drag.
    expect(mapDragToAim(40, 0, 200, 1).yawDeltaDeg).toBeCloseTo(33, 10);
    expect(mapDragToAim(40, 0, 100, 1).yawDeltaDeg).toBeCloseTo(66, 10);
  });

  it('scales both axes by touch sensitivity and clamps the sensitivity input', () => {
    expect(mapDragToAim(40, -40, 400, 1.5)).toEqual({
      yawDeltaDeg: 24.75,
      pitchDeltaDeg: 15.75,
    });
    expect(mapDragToAim(40, -40, 400, 2.5)).toEqual({
      yawDeltaDeg: 41.25,
      pitchDeltaDeg: 26.25,
    });
    expect(mapDragToAim(40, -40, 400, 0.4).yawDeltaDeg).toBeCloseTo(6.6, 10);
    expect(mapDragToAim(40, -40, 400, 0.4).pitchDeltaDeg).toBeCloseTo(4.2, 10);

    // Values outside the range behave exactly like the nearest bound.
    expect(mapDragToAim(40, -40, 400, 10)).toEqual(mapDragToAim(40, -40, 400, 2.5));
    expect(mapDragToAim(40, -40, 400, 0.01)).toEqual(mapDragToAim(40, -40, 400, 0.4));
    // Non-finite sensitivity falls back to the default 1.0.
    expect(mapDragToAim(40, -40, 400, Number.NaN)).toEqual(mapDragToAim(40, -40, 400, 1));
  });

  it('returns zero for a missing, zero, negative or non-finite short side', () => {
    const zero = { yawDeltaDeg: 0, pitchDeltaDeg: 0 };
    expect(mapDragToAim(40, -40, 0, 1)).toEqual(zero);
    expect(mapDragToAim(40, -40, -400, 1)).toEqual(zero);
    expect(mapDragToAim(40, -40, Number.NaN, 1)).toEqual(zero);
    expect(mapDragToAim(40, -40, Number.POSITIVE_INFINITY, 1)).toEqual(zero);
    expect(mapDragToAim(40, -40, Number.NEGATIVE_INFINITY, 1)).toEqual(zero);
  });

  it('treats non-finite pixel deltas as zero without poisoning the other axis', () => {
    expect(mapDragToAim(Number.NaN, 40, 400, 1)).toEqual({
      yawDeltaDeg: 0,
      pitchDeltaDeg: -10.5,
    });
    expect(mapDragToAim(40, Number.NaN, 400, 1)).toEqual({
      yawDeltaDeg: 16.5,
      pitchDeltaDeg: 0,
    });
    expect(mapDragToAim(Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, 400, 1)).toEqual({
      yawDeltaDeg: 0,
      pitchDeltaDeg: 0,
    });
  });

  it('has no artificial snapping or deadzone near zero', () => {
    const tinyYaw = mapDragToAim(0.0001, 0, 400, 1).yawDeltaDeg;
    const tinyPitch = mapDragToAim(0, -0.0001, 400, 1).pitchDeltaDeg;
    expect(tinyYaw).toBeGreaterThan(0);
    expect(tinyPitch).toBeGreaterThan(0);
    expect(mapDragToAim(-0.0001, 0.0001, 400, 1).yawDeltaDeg).toBeLessThan(0);
    expect(mapDragToAim(-0.0001, 0.0001, 400, 1).pitchDeltaDeg).toBeLessThan(0);
    expect(mapDragToAim(0, 0, 400, 1)).toEqual({ yawDeltaDeg: 0, pitchDeltaDeg: 0 });
  });
});

describe('clampPointerFrameDelta', () => {
  it('clamps the consumed frame delta to ±45° per axis', () => {
    expect(clampPointerFrameDelta({ yawDeltaDeg: 80, pitchDeltaDeg: -90 })).toEqual({
      yawDeltaDeg: 45,
      pitchDeltaDeg: -45,
    });
    expect(clampPointerFrameDelta({ yawDeltaDeg: -100, pitchDeltaDeg: 100 })).toEqual({
      yawDeltaDeg: -45,
      pitchDeltaDeg: 45,
    });
  });

  it('passes small deltas through unchanged and rejects non-finite values', () => {
    expect(clampPointerFrameDelta({ yawDeltaDeg: 12.5, pitchDeltaDeg: -3.25 })).toEqual({
      yawDeltaDeg: 12.5,
      pitchDeltaDeg: -3.25,
    });
    expect(clampPointerFrameDelta({ yawDeltaDeg: Number.NaN, pitchDeltaDeg: 2 })).toEqual({
      yawDeltaDeg: 0,
      pitchDeltaDeg: 2,
    });
    expect(
      clampPointerFrameDelta({
        yawDeltaDeg: Number.POSITIVE_INFINITY,
        pitchDeltaDeg: Number.NEGATIVE_INFINITY,
      }),
    ).toEqual({ yawDeltaDeg: 0, pitchDeltaDeg: 0 });
  });
});

describe('aim re-exports', () => {
  it('keeps wrapYawDeg and clampPitchDeg available from pointer-math', () => {
    expect(wrapYawDeg(-10)).toBe(350);
    expect(wrapYawDeg(725)).toBe(5);
    expect(clampPitchDeg(200)).toBe(80);
    expect(clampPitchDeg(-200)).toBe(-80);
  });
});
