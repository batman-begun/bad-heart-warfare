import type { AimDelta } from './types';
import { clampPointerFrameDelta, mapDragToAim } from './pointer-math';

/**
 * P0 WP1 — Pointer Events DOM adapter.
 *
 * One instance owns the aim drag on `surface` and the manual-fire contact on
 * `fireButton`. Roles are bound to a pointerId at pointerdown:
 *   - the first eligible pointer on the surface becomes `aimId`;
 *   - the first eligible pointer on the fire button becomes `fireId`.
 * Extra pointers are ignored, and the two roles may be held simultaneously.
 *
 * All gating decisions remain in the lead-owned controller; this adapter only
 * reports contact/fire state and accumulates aim deltas. Every mutation is
 * scoped to the controller instance (no module-level mutable state).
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

function zeroDelta(): AimDelta {
  return { yawDeltaDeg: 0, pitchDeltaDeg: 0 };
}

function normalizePointerType(value: string | undefined): string {
  return typeof value === 'string' && value.length > 0 ? value : 'unknown';
}

function preventDefaultIfCancelable(event: Event): void {
  if (event.cancelable) event.preventDefault();
}

function isInsideHud(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('[data-hud]') !== null;
}

function addFinite(current: number, delta: number): number {
  const next = current + delta;
  return Number.isFinite(next) ? next : 0;
}

/** Keep the documented touch-action contract even if CSS failed to load. */
function ensureTouchAction(element: HTMLElement): void {
  if (!element.style.touchAction || element.style.touchAction === 'auto') {
    element.style.touchAction = 'none';
  }
}

export function createPointerController(options: PointerControllerOptions): PointerController {
  ensureTouchAction(options.surface);
  ensureTouchAction(options.fireButton);

  let aimId: number | null = null;
  let fireId: number | null = null;
  let aimPointerType: string | null = null;
  let firePointerType: string | null = null;

  let lastX = 0;
  let lastY = 0;

  // Raw per-move degree sums; the ±45° cap is applied once when consumed.
  let pendingYawDeg = 0;
  let pendingPitchDeg = 0;

  // Pointer id -> element that successfully captured it. Used to release on reset/dispose.
  const capturedPointers = new Map<number, HTMLElement>();

  let disposed = false;

  function capturePointer(element: HTMLElement, pointerId: number): void {
    if (typeof element.setPointerCapture !== 'function') return;
    try {
      element.setPointerCapture(pointerId);
      capturedPointers.set(pointerId, element);
    } catch {
      // Capture is best-effort; the role still works while the pointer stays over the element.
    }
  }

  function releaseCapture(pointerId: number): void {
    const element = capturedPointers.get(pointerId);
    if (!element) return;
    capturedPointers.delete(pointerId);
    if (typeof element.releasePointerCapture !== 'function') return;
    try {
      element.releasePointerCapture(pointerId);
    } catch {
      // The browser may already have released it (pointerup/pointercancel).
    }
  }

  function clearAimPointer(pointerId: number, clearPending: boolean): void {
    if (aimId !== pointerId) return;
    aimId = null;
    aimPointerType = null;
    releaseCapture(pointerId);
    if (clearPending) {
      pendingYawDeg = 0;
      pendingPitchDeg = 0;
    }
  }

  function clearFirePointer(pointerId: number): void {
    if (fireId !== pointerId) return;
    fireId = null;
    firePointerType = null;
    releaseCapture(pointerId);
  }

  function reset(): void {
    const capturedIds = [...capturedPointers.keys()];
    aimId = null;
    fireId = null;
    aimPointerType = null;
    firePointerType = null;
    pendingYawDeg = 0;
    pendingPitchDeg = 0;
    lastX = 0;
    lastY = 0;
    // Clear ids before releasing so a synchronous lostpointercapture is a no-op.
    for (const pointerId of capturedIds) releaseCapture(pointerId);
  }

  function isFireButtonTarget(target: EventTarget | null): boolean {
    return target instanceof Node && options.fireButton.contains(target);
  }

  function handleSurfacePointerDown(event: PointerEvent): void {
    if (disposed || !options.isInputEnabled()) return;
    if (event.button !== 0) return;
    if (aimId !== null) return;
    if (isInsideHud(event.target)) return;

    preventDefaultIfCancelable(event);
    aimId = event.pointerId;
    aimPointerType = normalizePointerType(event.pointerType);
    lastX = event.clientX;
    lastY = event.clientY;
    capturePointer(options.surface, event.pointerId);
  }

  function handleSurfacePointerMove(event: PointerEvent): void {
    if (disposed) return;
    if (event.pointerId !== aimId) return;

    if (!options.isInputEnabled()) {
      reset();
      return;
    }

    const dxPx = event.clientX - lastX;
    const dyPx = event.clientY - lastY;
    lastX = event.clientX;
    lastY = event.clientY;

    if (typeof event.pointerType === 'string' && event.pointerType.length > 0) {
      aimPointerType = event.pointerType;
    }

    const mapping = options.getMapping();
    const delta = mapDragToAim(dxPx, dyPx, mapping.shortSidePx, mapping.touchSensitivity);
    pendingYawDeg = addFinite(pendingYawDeg, delta.yawDeltaDeg);
    pendingPitchDeg = addFinite(pendingPitchDeg, delta.pitchDeltaDeg);

    preventDefaultIfCancelable(event);
  }

  function handleSurfacePointerUp(event: PointerEvent): void {
    if (disposed) return;
    // Keep the accumulated delta: the last movement before release still applies.
    clearAimPointer(event.pointerId, false);
  }

  function handleSurfacePointerCancel(event: PointerEvent): void {
    if (disposed) return;
    clearAimPointer(event.pointerId, true);
  }

  function handleSurfaceLostPointerCapture(event: PointerEvent): void {
    if (disposed) return;
    // An expected loss after pointerup is already a no-op (aimId was cleared),
    // so the pending delta survives. An unexpected loss clears stale movement.
    clearAimPointer(event.pointerId, true);
  }

  function handleFirePointerDown(event: PointerEvent): void {
    if (disposed || !options.isInputEnabled()) return;
    if (event.button !== 0) return;
    if (fireId !== null) return;
    if (event.pointerId === aimId) return;
    if (isInsideHud(event.target) && !isFireButtonTarget(event.target)) return;

    preventDefaultIfCancelable(event);
    fireId = event.pointerId;
    firePointerType = normalizePointerType(event.pointerType);
    capturePointer(options.fireButton, event.pointerId);
  }

  function handleFirePointerUp(event: PointerEvent): void {
    if (disposed) return;
    clearFirePointer(event.pointerId);
  }

  function handleFirePointerCancel(event: PointerEvent): void {
    if (disposed) return;
    clearFirePointer(event.pointerId);
  }

  function handleFireLostPointerCapture(event: PointerEvent): void {
    if (disposed) return;
    clearFirePointer(event.pointerId);
  }

  function handleWindowBlur(): void {
    if (disposed) return;
    reset();
    options.onDisarmRequest?.('blur');
  }

  function handleVisibilityChange(): void {
    if (disposed || !document.hidden) return;
    reset();
    options.onDisarmRequest?.('hidden');
  }

  function handleOrientationChange(): void {
    if (disposed) return;
    reset();
    options.onDisarmRequest?.('orientation');
  }

  function handleResize(): void {
    if (disposed) return;
    reset();
  }

  const pointerListenerOptions: AddEventListenerOptions = { passive: false };
  const passiveListenerOptions: AddEventListenerOptions = { passive: true };

  options.surface.addEventListener('pointerdown', handleSurfacePointerDown, pointerListenerOptions);
  options.surface.addEventListener('pointermove', handleSurfacePointerMove, pointerListenerOptions);
  options.surface.addEventListener('pointerup', handleSurfacePointerUp, pointerListenerOptions);
  options.surface.addEventListener(
    'pointercancel',
    handleSurfacePointerCancel,
    pointerListenerOptions,
  );
  options.surface.addEventListener(
    'lostpointercapture',
    handleSurfaceLostPointerCapture,
    pointerListenerOptions,
  );

  options.fireButton.addEventListener('pointerdown', handleFirePointerDown, pointerListenerOptions);
  options.fireButton.addEventListener('pointerup', handleFirePointerUp, pointerListenerOptions);
  options.fireButton.addEventListener(
    'pointercancel',
    handleFirePointerCancel,
    pointerListenerOptions,
  );
  options.fireButton.addEventListener(
    'lostpointercapture',
    handleFireLostPointerCapture,
    pointerListenerOptions,
  );

  window.addEventListener('blur', handleWindowBlur, passiveListenerOptions);
  window.addEventListener('orientationchange', handleOrientationChange, passiveListenerOptions);
  window.addEventListener('resize', handleResize, passiveListenerOptions);
  document.addEventListener('visibilitychange', handleVisibilityChange, passiveListenerOptions);

  function consumeAimDelta(): AimDelta {
    if (disposed || !options.isInputEnabled()) {
      reset();
      return zeroDelta();
    }

    const delta = clampPointerFrameDelta({
      yawDeltaDeg: pendingYawDeg,
      pitchDeltaDeg: pendingPitchDeg,
    });
    pendingYawDeg = 0;
    pendingPitchDeg = 0;
    return delta;
  }

  function isAimContact(): boolean {
    return !disposed && aimId !== null && options.isInputEnabled();
  }

  function isManualFireHeld(): boolean {
    return !disposed && fireId !== null && options.isInputEnabled();
  }

  function getDebug(): PointerDebug {
    return {
      pointerType: aimPointerType ?? firePointerType ?? 'none',
      aiming: isAimContact(),
      manualFireHeld: isManualFireHeld(),
      aimPointerId: aimId,
      firePointerId: fireId,
    };
  }

  function dispose(): void {
    if (disposed) return;
    disposed = true;

    options.surface.removeEventListener('pointerdown', handleSurfacePointerDown);
    options.surface.removeEventListener('pointermove', handleSurfacePointerMove);
    options.surface.removeEventListener('pointerup', handleSurfacePointerUp);
    options.surface.removeEventListener('pointercancel', handleSurfacePointerCancel);
    options.surface.removeEventListener('lostpointercapture', handleSurfaceLostPointerCapture);

    options.fireButton.removeEventListener('pointerdown', handleFirePointerDown);
    options.fireButton.removeEventListener('pointerup', handleFirePointerUp);
    options.fireButton.removeEventListener('pointercancel', handleFirePointerCancel);
    options.fireButton.removeEventListener('lostpointercapture', handleFireLostPointerCapture);

    window.removeEventListener('blur', handleWindowBlur);
    window.removeEventListener('orientationchange', handleOrientationChange);
    window.removeEventListener('resize', handleResize);
    document.removeEventListener('visibilitychange', handleVisibilityChange);

    reset();
  }

  return {
    consumeAimDelta,
    isAimContact,
    isManualFireHeld,
    getDebug,
    reset,
    dispose,
  };
}
