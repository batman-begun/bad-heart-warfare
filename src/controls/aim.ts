import type { AimDelta } from './types';

/** Pitch clamp used for the abstract arena (playable horizon coverage without inversion). */
export const PITCH_MIN_DEG = -80;
export const PITCH_MAX_DEG = 80;

/** Maximum aim change applied per rendered frame/step to avoid resize or hitch jumps. */
export const MAX_DELTA_PER_FRAME_DEG = 45;

export function wrapYawDeg(yawDeg: number): number {
  if (!Number.isFinite(yawDeg)) return 0;
  return ((yawDeg % 360) + 360) % 360;
}

export function clampPitchDeg(pitchDeg: number): number {
  if (!Number.isFinite(pitchDeg)) return 0;
  return Math.min(PITCH_MAX_DEG, Math.max(PITCH_MIN_DEG, pitchDeg));
}

export function clampAimDelta(
  delta: AimDelta,
  maxPerAxisDeg: number = MAX_DELTA_PER_FRAME_DEG,
): AimDelta {
  const clamp = (value: number): number => {
    if (!Number.isFinite(value)) return 0;
    return Math.min(maxPerAxisDeg, Math.max(-maxPerAxisDeg, value));
  };
  return {
    yawDeltaDeg: clamp(delta.yawDeltaDeg),
    pitchDeltaDeg: clamp(delta.pitchDeltaDeg),
  };
}

export function applyAimDelta(
  yawDeg: number,
  pitchDeg: number,
  delta: AimDelta,
): { yawDeg: number; pitchDeg: number } {
  return {
    yawDeg: wrapYawDeg(yawDeg + delta.yawDeltaDeg),
    pitchDeg: clampPitchDeg(pitchDeg + delta.pitchDeltaDeg),
  };
}
