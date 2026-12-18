import type { AimDelta } from './types';
import { clampAimDelta, wrapYawDeg, clampPitchDeg } from './aim';

/**
 * P0 WP1 contract — touch mapping pure math.
 * Replace this stub with the real implementation; keep exported names/signatures stable.
 */
export const TOUCH_YAW_DEG_PER_SHORT_SIDE = 165;
export const TOUCH_PITCH_DEG_PER_SHORT_SIDE = 105;
export const TOUCH_SENSITIVITY_MIN = 0.4;
export const TOUCH_SENSITIVITY_MAX = 2.5;
export const TOUCH_SENSITIVITY_DEFAULT = 1.0;

export function clampTouchSensitivity(value: number): number {
  if (!Number.isFinite(value)) return TOUCH_SENSITIVITY_DEFAULT;
  return Math.min(TOUCH_SENSITIVITY_MAX, Math.max(TOUCH_SENSITIVITY_MIN, value));
}

export function mapDragToAim(
  _dxPx: number,
  _dyPx: number,
  _shortSidePx: number,
  _touchSensitivity: number,
): AimDelta {
  return { yawDeltaDeg: 0, pitchDeltaDeg: 0 };
}

export function clampPointerFrameDelta(delta: AimDelta): AimDelta {
  return clampAimDelta(delta);
}

export { wrapYawDeg, clampPitchDeg };
