import type { AimDelta } from './types';
import { MAX_DELTA_PER_FRAME_DEG, clampAimDelta, clampPitchDeg, wrapYawDeg } from './aim';

/**
 * Touch mapping pure math (P0 WP1).
 *
 * A drag of `dx` CSS pixels across the short viewport side rotates yaw by
 * `dx / shortSide * 165° * sensitivity`. Vertical drag is inverted so that a
 * finger moving up looks up (positive pitch). The mapping is relative and
 * stateless: pointer.ts accumulates these per-move deltas and the controller
 * applies the frame sum once per step.
 */
export const TOUCH_YAW_DEG_PER_SHORT_SIDE = 165;
export const TOUCH_PITCH_DEG_PER_SHORT_SIDE = 105;
export const TOUCH_SENSITIVITY_MIN = 0.4;
export const TOUCH_SENSITIVITY_MAX = 2.5;
export const TOUCH_SENSITIVITY_DEFAULT = 1.0;

/** Clamp a user sensitivity value into the documented 0.4..2.5 range. */
export function clampTouchSensitivity(value: number): number {
  if (!Number.isFinite(value)) return TOUCH_SENSITIVITY_DEFAULT;
  return Math.min(TOUCH_SENSITIVITY_MAX, Math.max(TOUCH_SENSITIVITY_MIN, value));
}

/**
 * Convert a CSS-pixel drag into a yaw/pitch delta in degrees.
 *
 * Sign convention: positive `dx` (drag right) increases yaw; positive `dy`
 * (drag down) decreases pitch, so dragging up looks up. There is deliberately
 * no deadzone or rounding — tiny drags produce tiny deltas.
 */
export function mapDragToAim(
  dxPx: number,
  dyPx: number,
  shortSidePx: number,
  touchSensitivity: number,
): AimDelta {
  if (!Number.isFinite(shortSidePx) || shortSidePx <= 0) {
    return { yawDeltaDeg: 0, pitchDeltaDeg: 0 };
  }

  const dx = Number.isFinite(dxPx) ? dxPx : 0;
  const dy = Number.isFinite(dyPx) ? dyPx : 0;
  const sensitivity = clampTouchSensitivity(touchSensitivity);
  const yawDeltaDeg = (dx / shortSidePx) * TOUCH_YAW_DEG_PER_SHORT_SIDE * sensitivity;
  const pitchDeltaDeg = (-dy / shortSidePx) * TOUCH_PITCH_DEG_PER_SHORT_SIDE * sensitivity;

  return {
    // Normalize -0 to 0 so idle axes compare/display cleanly.
    yawDeltaDeg: yawDeltaDeg === 0 ? 0 : yawDeltaDeg,
    pitchDeltaDeg: pitchDeltaDeg === 0 ? 0 : pitchDeltaDeg,
  };
}

/**
 * Clamp a frame's accumulated aim delta to ±45° per axis and reject non-finite
 * values. The pointer adapter accumulates raw per-move deltas and applies this
 * cap once per consumed frame so resize/hitch jumps cannot teleport the aim.
 */
export function clampPointerFrameDelta(delta: AimDelta): AimDelta {
  return clampAimDelta(delta, MAX_DELTA_PER_FRAME_DEG);
}

export { wrapYawDeg, clampPitchDeg };
