import type { AimDelta } from './types';

/**
 * P0 WP1 contract — DOM pointer adapter.
 * Replace this stub with the real Pointer Events implementation; keep exported names/signatures stable.
 */
export interface PointerMapping {
  shortSidePx: number;
  touchSensitivity: number;
}

export interface PointerDebug {
  pointerType: string;
  aiming: boolean;
  manualFireHeld: boolean;
  aimPointerId: number | null;
  firePointerId: number | null;
}

export type DisarmReason = 'blur' | 'hidden' | 'orientation';

export interface PointerControllerOptions {
  /** Canvas element that receives aiming drags (HUD is a sibling overlay with pointer-events:none). */
  surface: HTMLElement;
  /** Manual fire button; separate pointer id, pointer capture, only fires while manual mode armed. */
  fireButton: HTMLElement;
  /** False when paused/idle/portrait/menu — new pointer downs ignored and fire suppressed. */
  isInputEnabled: () => boolean;
  /** Dynamic mapping (short side = min(viewport width, viewport height), clamped sensitivity). */
  getMapping: () => PointerMapping;
  /** Called after internal reset caused by blur / visibility hidden / orientation/resize. */
  onDisarmRequest?: (reason: DisarmReason) => void;
}

export interface PointerController {
  /** Returns accumulated aim delta since last call, clamped to ±45° per axis, then clears the accumulator. */
  consumeAimDelta(): AimDelta;
  /** True while an aim pointer is down on the surface. */
  isAimContact(): boolean;
  /** True while the fire pointer is held (manual fire button). */
  isManualFireHeld(): boolean;
  getDebug(): PointerDebug;
  /** Clears all pointer roles, captures, accumulators and debug state (pause/blur/menu/restart). */
  reset(): void;
  dispose(): void;
}

export function createPointerController(_options: PointerControllerOptions): PointerController {
  return {
    consumeAimDelta: () => ({ yawDeltaDeg: 0, pitchDeltaDeg: 0 }),
    isAimContact: () => false,
    isManualFireHeld: () => false,
    getDebug: () => ({
      pointerType: 'none',
      aiming: false,
      manualFireHeld: false,
      aimPointerId: null,
      firePointerId: null,
    }),
    reset: () => {},
    dispose: () => {},
  };
}
