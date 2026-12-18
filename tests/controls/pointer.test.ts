import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPointerController } from '../../src/controls/pointer';
import type { DisarmReason, PointerController, PointerMapping } from '../../src/controls/pointer';

interface CaptureMocks {
  set: ReturnType<typeof vi.fn>;
  release: ReturnType<typeof vi.fn>;
}

interface PointerInit {
  pointerId?: number;
  pointerType?: string;
  clientX?: number;
  clientY?: number;
  button?: number;
}

function stubPointerCapture(element: HTMLElement): CaptureMocks {
  const set = vi.fn();
  const release = vi.fn();
  Object.defineProperty(element, 'setPointerCapture', { value: set, configurable: true });
  Object.defineProperty(element, 'releasePointerCapture', { value: release, configurable: true });
  return { set, release };
}

/**
 * jsdom may not construct PointerEvent with all fields; build a plain Event and
 * define the pointer fields the adapter reads. This also proves the adapter does
 * not depend on `instanceof PointerEvent`.
 */
function dispatchPointer(target: EventTarget, type: string, init: PointerInit = {}): Event {
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperties(event, {
    pointerId: { value: init.pointerId ?? 1 },
    pointerType: { value: init.pointerType ?? 'touch' },
    clientX: { value: init.clientX ?? 0 },
    clientY: { value: init.clientY ?? 0 },
    button: { value: init.button ?? 0 },
  });
  target.dispatchEvent(event);
  return event;
}

function setDocumentHidden(hidden: boolean): void {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
}

function expectDelta(
  actual: { yawDeltaDeg: number; pitchDeltaDeg: number },
  yaw: number,
  pitch: number,
): void {
  expect(actual.yawDeltaDeg).toBeCloseTo(yaw, 10);
  expect(actual.pitchDeltaDeg).toBeCloseTo(pitch, 10);
}

let surface: HTMLCanvasElement;
let fireButton: HTMLButtonElement;
let surfaceCapture: CaptureMocks;
let fireCapture: CaptureMocks;
let enabled: boolean;
let mapping: PointerMapping;
let onDisarm: (reason: DisarmReason) => void;
let controller: PointerController | null;

function ctrl(): PointerController {
  if (!controller) throw new Error('pointer controller not created');
  return controller;
}

beforeEach(() => {
  document.body.replaceChildren();
  surface = document.createElement('canvas');
  fireButton = document.createElement('button');
  fireButton.dataset.hud = '';
  document.body.append(surface, fireButton);
  surfaceCapture = stubPointerCapture(surface);
  fireCapture = stubPointerCapture(fireButton);
  enabled = true;
  mapping = { shortSidePx: 400, touchSensitivity: 1 };
  onDisarm = vi.fn();
  controller = createPointerController({
    surface,
    fireButton,
    isInputEnabled: () => enabled,
    getMapping: () => mapping,
    onDisarmRequest: onDisarm,
  });
});

afterEach(() => {
  controller?.dispose();
  controller = null;
  Reflect.deleteProperty(document, 'hidden');
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

describe('pointer roles and aim accumulation', () => {
  it('starts idle', () => {
    expect(ctrl().getDebug()).toEqual({
      pointerType: 'none',
      aiming: false,
      manualFireHeld: false,
      aimPointerId: null,
      firePointerId: null,
    });
    expect(ctrl().isAimContact()).toBe(false);
    expect(ctrl().isManualFireHeld()).toBe(false);
    expect(ctrl().consumeAimDelta()).toEqual({ yawDeltaDeg: 0, pitchDeltaDeg: 0 });
  });

  it('maps an aim drag, captures the pointer and consumes the delta once', () => {
    const down = dispatchPointer(surface, 'pointerdown', {
      pointerId: 1,
      pointerType: 'touch',
      clientX: 100,
      clientY: 100,
    });
    expect(down.defaultPrevented).toBe(true);
    expect(surfaceCapture.set).toHaveBeenCalledWith(1);
    expect(ctrl().isAimContact()).toBe(true);
    expect(ctrl().getDebug().pointerType).toBe('touch');
    expect(ctrl().getDebug().aimPointerId).toBe(1);

    const move = dispatchPointer(surface, 'pointermove', {
      pointerId: 1,
      clientX: 140,
      clientY: 100,
    });
    expect(move.defaultPrevented).toBe(true);
    dispatchPointer(surface, 'pointermove', { pointerId: 1, clientX: 140, clientY: 60 });

    expectDelta(ctrl().consumeAimDelta(), 16.5, 10.5);
    expect(ctrl().consumeAimDelta()).toEqual({ yawDeltaDeg: 0, pitchDeltaDeg: 0 });
    // Consuming does not end contact.
    expect(ctrl().isAimContact()).toBe(true);
  });

  it('accumulates multiple moves within a frame', () => {
    dispatchPointer(surface, 'pointerdown', { pointerId: 1, clientX: 0, clientY: 0 });
    dispatchPointer(surface, 'pointermove', { pointerId: 1, clientX: 40, clientY: 0 });
    dispatchPointer(surface, 'pointermove', { pointerId: 1, clientX: 80, clientY: 0 });

    expectDelta(ctrl().consumeAimDelta(), 33, 0);
    expect(ctrl().consumeAimDelta()).toEqual({ yawDeltaDeg: 0, pitchDeltaDeg: 0 });
  });

  it('caps the consumed frame delta at ±45° per axis after accumulation', () => {
    dispatchPointer(surface, 'pointerdown', { pointerId: 1, clientX: 0, clientY: 0 });
    dispatchPointer(surface, 'pointermove', { pointerId: 1, clientX: 200, clientY: 0 });
    dispatchPointer(surface, 'pointermove', { pointerId: 1, clientX: 400, clientY: 0 });
    expectDelta(ctrl().consumeAimDelta(), 45, 0);

    dispatchPointer(surface, 'pointermove', { pointerId: 1, clientX: 400, clientY: -200 });
    dispatchPointer(surface, 'pointermove', { pointerId: 1, clientX: 400, clientY: -400 });
    expectDelta(ctrl().consumeAimDelta(), 0, 45);

    // The cap discards the excess rather than carrying it into the next frame.
    expect(ctrl().consumeAimDelta()).toEqual({ yawDeltaDeg: 0, pitchDeltaDeg: 0 });
  });

  it('uses the current mapping on every move', () => {
    mapping = { shortSidePx: 800, touchSensitivity: 1 };
    dispatchPointer(surface, 'pointerdown', { pointerId: 1, clientX: 0, clientY: 0 });
    dispatchPointer(surface, 'pointermove', { pointerId: 1, clientX: 40, clientY: 0 });
    mapping = { shortSidePx: 400, touchSensitivity: 1 };
    dispatchPointer(surface, 'pointermove', { pointerId: 1, clientX: 80, clientY: 0 });

    expectDelta(ctrl().consumeAimDelta(), 24.75, 0);
  });

  it('produces no delta for an invalid short side but keeps contact', () => {
    mapping = { shortSidePx: 0, touchSensitivity: 1 };
    dispatchPointer(surface, 'pointerdown', { pointerId: 1, clientX: 0, clientY: 0 });
    dispatchPointer(surface, 'pointermove', { pointerId: 1, clientX: 40, clientY: -40 });

    expect(ctrl().consumeAimDelta()).toEqual({ yawDeltaDeg: 0, pitchDeltaDeg: 0 });
    expect(ctrl().isAimContact()).toBe(true);
  });

  it('keeps the final delta after pointerup', () => {
    dispatchPointer(surface, 'pointerdown', { pointerId: 1, clientX: 0, clientY: 0 });
    dispatchPointer(surface, 'pointermove', { pointerId: 1, clientX: 40, clientY: 0 });
    dispatchPointer(surface, 'pointerup', { pointerId: 1, clientX: 40, clientY: 0 });

    expect(ctrl().isAimContact()).toBe(false);
    expectDelta(ctrl().consumeAimDelta(), 16.5, 0);
  });

  it('clears pending movement on pointercancel', () => {
    dispatchPointer(surface, 'pointerdown', { pointerId: 1, clientX: 0, clientY: 0 });
    dispatchPointer(surface, 'pointermove', { pointerId: 1, clientX: 40, clientY: 0 });
    dispatchPointer(surface, 'pointercancel', { pointerId: 1 });

    expect(ctrl().isAimContact()).toBe(false);
    expect(ctrl().consumeAimDelta()).toEqual({ yawDeltaDeg: 0, pitchDeltaDeg: 0 });
  });

  it('clears pending movement on an unexpected lostpointercapture', () => {
    dispatchPointer(surface, 'pointerdown', { pointerId: 1, clientX: 0, clientY: 0 });
    dispatchPointer(surface, 'pointermove', { pointerId: 1, clientX: 40, clientY: 0 });
    dispatchPointer(surface, 'lostpointercapture', { pointerId: 1 });

    expect(ctrl().isAimContact()).toBe(false);
    expect(ctrl().consumeAimDelta()).toEqual({ yawDeltaDeg: 0, pitchDeltaDeg: 0 });
  });

  it('keeps the final delta when lostpointercapture follows pointerup', () => {
    dispatchPointer(surface, 'pointerdown', { pointerId: 1, clientX: 0, clientY: 0 });
    dispatchPointer(surface, 'pointermove', { pointerId: 1, clientX: 40, clientY: 0 });
    dispatchPointer(surface, 'pointerup', { pointerId: 1 });
    dispatchPointer(surface, 'lostpointercapture', { pointerId: 1 });

    expectDelta(ctrl().consumeAimDelta(), 16.5, 0);
  });
});

describe('multi-pointer roles', () => {
  it('holds aim and manual fire simultaneously with independent pointer ids', () => {
    dispatchPointer(surface, 'pointerdown', { pointerId: 1, clientX: 100, clientY: 100 });
    dispatchPointer(fireButton, 'pointerdown', { pointerId: 2, clientX: 300, clientY: 300 });

    expect(ctrl().isAimContact()).toBe(true);
    expect(ctrl().isManualFireHeld()).toBe(true);
    expect(ctrl().getDebug()).toMatchObject({ aimPointerId: 1, firePointerId: 2 });
    expect(surfaceCapture.set).toHaveBeenCalledWith(1);
    expect(fireCapture.set).toHaveBeenCalledWith(2);

    dispatchPointer(surface, 'pointermove', { pointerId: 1, clientX: 140, clientY: 100 });
    expectDelta(ctrl().consumeAimDelta(), 16.5, 0);

    dispatchPointer(fireButton, 'pointerup', { pointerId: 2 });
    expect(ctrl().isManualFireHeld()).toBe(false);
    expect(ctrl().isAimContact()).toBe(true);

    dispatchPointer(surface, 'pointerup', { pointerId: 1 });
    expect(ctrl().isAimContact()).toBe(false);
  });

  it('ignores extra canvas pointers and never replaces the aim pointer', () => {
    dispatchPointer(surface, 'pointerdown', { pointerId: 1, clientX: 0, clientY: 0 });
    dispatchPointer(surface, 'pointerdown', { pointerId: 2, clientX: 200, clientY: 200 });

    expect(ctrl().getDebug().aimPointerId).toBe(1);
    expect(surfaceCapture.set).toHaveBeenCalledTimes(1);
    expect(surfaceCapture.set).toHaveBeenCalledWith(1);

    dispatchPointer(surface, 'pointermove', { pointerId: 2, clientX: 240, clientY: 200 });
    expect(ctrl().consumeAimDelta()).toEqual({ yawDeltaDeg: 0, pitchDeltaDeg: 0 });

    dispatchPointer(surface, 'pointerup', { pointerId: 2 });
    expect(ctrl().isAimContact()).toBe(true);

    dispatchPointer(surface, 'pointermove', { pointerId: 1, clientX: 40, clientY: 0 });
    expectDelta(ctrl().consumeAimDelta(), 16.5, 0);
  });

  it('ignores extra fire pointers and never replaces the fire pointer', () => {
    dispatchPointer(fireButton, 'pointerdown', { pointerId: 2 });
    dispatchPointer(fireButton, 'pointerdown', { pointerId: 3 });

    expect(ctrl().getDebug().firePointerId).toBe(2);
    expect(fireCapture.set).toHaveBeenCalledTimes(1);
    expect(fireCapture.set).toHaveBeenCalledWith(2);

    dispatchPointer(fireButton, 'pointerup', { pointerId: 3 });
    expect(ctrl().isManualFireHeld()).toBe(true);

    dispatchPointer(fireButton, 'pointerup', { pointerId: 2 });
    expect(ctrl().isManualFireHeld()).toBe(false);
  });

  it('does not let the fire pointer hijack aim movement', () => {
    dispatchPointer(surface, 'pointerdown', { pointerId: 1, clientX: 0, clientY: 0 });
    dispatchPointer(fireButton, 'pointerdown', { pointerId: 2 });

    // Even if a move for the fire pointer reaches the surface, it is ignored.
    dispatchPointer(surface, 'pointermove', { pointerId: 2, clientX: 200, clientY: 200 });
    expect(ctrl().consumeAimDelta()).toEqual({ yawDeltaDeg: 0, pitchDeltaDeg: 0 });
    expect(ctrl().getDebug().aimPointerId).toBe(1);

    dispatchPointer(surface, 'pointermove', { pointerId: 1, clientX: 40, clientY: 0 });
    expectDelta(ctrl().consumeAimDelta(), 16.5, 0);
  });

  it('does not let one pointer hold both aim and fire', () => {
    dispatchPointer(surface, 'pointerdown', { pointerId: 1, clientX: 0, clientY: 0 });
    dispatchPointer(fireButton, 'pointerdown', { pointerId: 1 });

    expect(ctrl().isAimContact()).toBe(true);
    expect(ctrl().isManualFireHeld()).toBe(false);
    expect(ctrl().getDebug().firePointerId).toBeNull();
    expect(fireCapture.set).not.toHaveBeenCalled();
  });

  it('releases fire independently of aim', () => {
    dispatchPointer(surface, 'pointerdown', { pointerId: 1 });
    dispatchPointer(fireButton, 'pointerdown', { pointerId: 2 });

    dispatchPointer(surface, 'pointerup', { pointerId: 1 });
    expect(ctrl().isAimContact()).toBe(false);
    expect(ctrl().isManualFireHeld()).toBe(true);

    dispatchPointer(fireButton, 'pointerup', { pointerId: 2 });
    expect(ctrl().isManualFireHeld()).toBe(false);
  });

  it('reports the type of the remaining contact', () => {
    dispatchPointer(surface, 'pointerdown', {
      pointerId: 1,
      pointerType: 'touch',
      clientX: 0,
      clientY: 0,
    });
    dispatchPointer(fireButton, 'pointerdown', { pointerId: 2, pointerType: 'pen' });
    expect(ctrl().getDebug().pointerType).toBe('touch');

    dispatchPointer(surface, 'pointerup', { pointerId: 1 });
    expect(ctrl().getDebug().pointerType).toBe('pen');

    dispatchPointer(fireButton, 'pointerup', { pointerId: 2 });
    expect(ctrl().getDebug().pointerType).toBe('none');

    dispatchPointer(surface, 'pointerdown', { pointerId: 3, pointerType: '' });
    expect(ctrl().getDebug().pointerType).toBe('unknown');
  });
});

describe('gating', () => {
  it('ignores all pointerdowns while input is disabled', () => {
    enabled = false;

    const surfaceDown = dispatchPointer(surface, 'pointerdown', { pointerId: 1 });
    const fireDown = dispatchPointer(fireButton, 'pointerdown', { pointerId: 2 });

    expect(surfaceDown.defaultPrevented).toBe(false);
    expect(fireDown.defaultPrevented).toBe(false);
    expect(ctrl().isAimContact()).toBe(false);
    expect(ctrl().isManualFireHeld()).toBe(false);
    expect(surfaceCapture.set).not.toHaveBeenCalled();
    expect(fireCapture.set).not.toHaveBeenCalled();

    enabled = true;
    dispatchPointer(surface, 'pointerdown', { pointerId: 3 });
    expect(ctrl().isAimContact()).toBe(true);
  });

  it('ignores non-primary mouse buttons', () => {
    dispatchPointer(surface, 'pointerdown', {
      pointerId: 1,
      pointerType: 'mouse',
      button: 2,
    });
    expect(ctrl().isAimContact()).toBe(false);
    expect(surfaceCapture.set).not.toHaveBeenCalled();

    dispatchPointer(fireButton, 'pointerdown', {
      pointerId: 2,
      pointerType: 'mouse',
      button: 2,
    });
    expect(ctrl().isManualFireHeld()).toBe(false);
    expect(fireCapture.set).not.toHaveBeenCalled();

    dispatchPointer(surface, 'pointerdown', {
      pointerId: 3,
      pointerType: 'mouse',
      button: 0,
    });
    expect(ctrl().isAimContact()).toBe(true);
  });

  it('ignores pointerdowns on HUD targets over the surface', () => {
    const hud = document.createElement('div');
    hud.dataset.hud = '';
    surface.appendChild(hud);

    const down = dispatchPointer(hud, 'pointerdown', { pointerId: 7 });
    expect(down.defaultPrevented).toBe(false);
    expect(ctrl().isAimContact()).toBe(false);
    expect(surfaceCapture.set).not.toHaveBeenCalled();

    dispatchPointer(surface, 'pointerdown', { pointerId: 8 });
    expect(ctrl().isAimContact()).toBe(true);
  });

  it('accepts fire-button descendants despite their data-hud ancestor', () => {
    const label = document.createElement('span');
    fireButton.appendChild(label);

    dispatchPointer(label, 'pointerdown', { pointerId: 9 });
    expect(ctrl().isManualFireHeld()).toBe(true);
    expect(fireCapture.set).toHaveBeenCalledWith(9);
  });

  it('reports contact/fire false while disabled without losing the roles', () => {
    dispatchPointer(surface, 'pointerdown', { pointerId: 1 });
    dispatchPointer(fireButton, 'pointerdown', { pointerId: 2 });

    enabled = false;
    expect(ctrl().isAimContact()).toBe(false);
    expect(ctrl().isManualFireHeld()).toBe(false);
    expect(ctrl().getDebug()).toMatchObject({
      aiming: false,
      manualFireHeld: false,
      aimPointerId: 1,
      firePointerId: 2,
    });

    enabled = true;
    expect(ctrl().isAimContact()).toBe(true);
    expect(ctrl().isManualFireHeld()).toBe(true);
  });

  it('resets and returns zero when consumed while disabled', () => {
    dispatchPointer(surface, 'pointerdown', { pointerId: 1, clientX: 0, clientY: 0 });
    dispatchPointer(surface, 'pointermove', { pointerId: 1, clientX: 40, clientY: 0 });

    enabled = false;
    expect(ctrl().consumeAimDelta()).toEqual({ yawDeltaDeg: 0, pitchDeltaDeg: 0 });
    expect(ctrl().isAimContact()).toBe(false);
    expect(ctrl().getDebug().aimPointerId).toBeNull();
    expect(surfaceCapture.release).toHaveBeenCalledWith(1);

    enabled = true;
    expect(ctrl().consumeAimDelta()).toEqual({ yawDeltaDeg: 0, pitchDeltaDeg: 0 });
    expect(ctrl().isAimContact()).toBe(false);
  });

  it('resets and ignores pointermove while disabled', () => {
    dispatchPointer(surface, 'pointerdown', { pointerId: 1, clientX: 0, clientY: 0 });

    enabled = false;
    const move = dispatchPointer(surface, 'pointermove', {
      pointerId: 1,
      clientX: 40,
      clientY: 0,
    });
    expect(move.defaultPrevented).toBe(false);
    expect(surfaceCapture.release).toHaveBeenCalledWith(1);

    enabled = true;
    expect(ctrl().consumeAimDelta()).toEqual({ yawDeltaDeg: 0, pitchDeltaDeg: 0 });
    expect(ctrl().isAimContact()).toBe(false);
  });
});

describe('end events', () => {
  it('clears only the matching role on pointerup', () => {
    dispatchPointer(surface, 'pointerdown', { pointerId: 1 });
    dispatchPointer(fireButton, 'pointerdown', { pointerId: 2 });

    dispatchPointer(surface, 'pointerup', { pointerId: 99 });
    expect(ctrl().isAimContact()).toBe(true);
    expect(ctrl().isManualFireHeld()).toBe(true);

    dispatchPointer(surface, 'pointerup', { pointerId: 1 });
    expect(ctrl().isAimContact()).toBe(false);
    expect(ctrl().isManualFireHeld()).toBe(true);

    dispatchPointer(fireButton, 'pointerup', { pointerId: 2 });
    expect(ctrl().isManualFireHeld()).toBe(false);
  });

  it('clears only the matching role on pointercancel', () => {
    dispatchPointer(surface, 'pointerdown', { pointerId: 1 });
    dispatchPointer(fireButton, 'pointerdown', { pointerId: 2 });

    dispatchPointer(surface, 'pointercancel', { pointerId: 99 });
    expect(ctrl().isAimContact()).toBe(true);
    expect(ctrl().isManualFireHeld()).toBe(true);

    dispatchPointer(surface, 'pointercancel', { pointerId: 1 });
    expect(ctrl().isAimContact()).toBe(false);
    expect(ctrl().isManualFireHeld()).toBe(true);

    dispatchPointer(fireButton, 'pointercancel', { pointerId: 2 });
    expect(ctrl().isManualFireHeld()).toBe(false);
  });

  it('clears only the matching role on lostpointercapture', () => {
    dispatchPointer(surface, 'pointerdown', { pointerId: 1 });
    dispatchPointer(fireButton, 'pointerdown', { pointerId: 2 });

    dispatchPointer(surface, 'lostpointercapture', { pointerId: 99 });
    expect(ctrl().isAimContact()).toBe(true);
    expect(ctrl().isManualFireHeld()).toBe(true);

    dispatchPointer(surface, 'lostpointercapture', { pointerId: 1 });
    expect(ctrl().isAimContact()).toBe(false);
    expect(ctrl().isManualFireHeld()).toBe(true);

    dispatchPointer(fireButton, 'lostpointercapture', { pointerId: 2 });
    expect(ctrl().isManualFireHeld()).toBe(false);
  });
});

describe('reset and lifecycle', () => {
  it('resets roles, accumulator and captures without requesting disarm', () => {
    dispatchPointer(surface, 'pointerdown', { pointerId: 1, clientX: 0, clientY: 0 });
    dispatchPointer(surface, 'pointermove', { pointerId: 1, clientX: 40, clientY: 0 });
    dispatchPointer(fireButton, 'pointerdown', { pointerId: 2 });

    ctrl().reset();

    expect(ctrl().isAimContact()).toBe(false);
    expect(ctrl().isManualFireHeld()).toBe(false);
    expect(ctrl().consumeAimDelta()).toEqual({ yawDeltaDeg: 0, pitchDeltaDeg: 0 });
    expect(ctrl().getDebug()).toEqual({
      pointerType: 'none',
      aiming: false,
      manualFireHeld: false,
      aimPointerId: null,
      firePointerId: null,
    });
    expect(surfaceCapture.release).toHaveBeenCalledWith(1);
    expect(fireCapture.release).toHaveBeenCalledWith(2);
    expect(onDisarm).not.toHaveBeenCalled();
  });

  it('is idempotent on reset', () => {
    dispatchPointer(surface, 'pointerdown', { pointerId: 1 });
    ctrl().reset();
    ctrl().reset();

    expect(surfaceCapture.release).toHaveBeenCalledTimes(1);
    expect(surfaceCapture.release).toHaveBeenCalledWith(1);
    expect(ctrl().isAimContact()).toBe(false);
  });

  it('resets and requests disarm on window blur, even without contacts', () => {
    window.dispatchEvent(new Event('blur'));
    expect(onDisarm).toHaveBeenCalledTimes(1);
    expect(onDisarm).toHaveBeenCalledWith('blur');

    dispatchPointer(surface, 'pointerdown', { pointerId: 1 });
    dispatchPointer(fireButton, 'pointerdown', { pointerId: 2 });
    window.dispatchEvent(new Event('blur'));

    expect(onDisarm).toHaveBeenCalledTimes(2);
    expect(ctrl().isAimContact()).toBe(false);
    expect(ctrl().isManualFireHeld()).toBe(false);
    expect(surfaceCapture.release).toHaveBeenCalledWith(1);
    expect(fireCapture.release).toHaveBeenCalledWith(2);
  });

  it('resets and requests hidden disarm on visibilitychange', () => {
    setDocumentHidden(true);
    dispatchPointer(surface, 'pointerdown', { pointerId: 1 });

    document.dispatchEvent(new Event('visibilitychange'));

    expect(ctrl().isAimContact()).toBe(false);
    expect(onDisarm).toHaveBeenCalledWith('hidden');
    expect(surfaceCapture.release).toHaveBeenCalledWith(1);
  });

  it('does nothing on visibilitychange while visible', () => {
    setDocumentHidden(false);
    dispatchPointer(surface, 'pointerdown', { pointerId: 1 });

    document.dispatchEvent(new Event('visibilitychange'));

    expect(ctrl().isAimContact()).toBe(true);
    expect(onDisarm).not.toHaveBeenCalled();
  });

  it('resets and requests orientation disarm on orientationchange', () => {
    dispatchPointer(surface, 'pointerdown', { pointerId: 1 });

    window.dispatchEvent(new Event('orientationchange'));

    expect(ctrl().isAimContact()).toBe(false);
    expect(onDisarm).toHaveBeenCalledWith('orientation');
    expect(surfaceCapture.release).toHaveBeenCalledWith(1);
  });

  it('resets silently on resize', () => {
    dispatchPointer(surface, 'pointerdown', { pointerId: 1, clientX: 0, clientY: 0 });
    dispatchPointer(surface, 'pointermove', { pointerId: 1, clientX: 40, clientY: 0 });

    window.dispatchEvent(new Event('resize'));

    expect(ctrl().isAimContact()).toBe(false);
    expect(ctrl().consumeAimDelta()).toEqual({ yawDeltaDeg: 0, pitchDeltaDeg: 0 });
    expect(onDisarm).not.toHaveBeenCalled();
    expect(surfaceCapture.release).toHaveBeenCalledWith(1);
  });

  it('removes listeners on dispose and is idempotent', () => {
    dispatchPointer(surface, 'pointerdown', { pointerId: 1 });
    dispatchPointer(fireButton, 'pointerdown', { pointerId: 2 });

    ctrl().dispose();
    expect(ctrl().isAimContact()).toBe(false);
    expect(ctrl().isManualFireHeld()).toBe(false);
    expect(ctrl().consumeAimDelta()).toEqual({ yawDeltaDeg: 0, pitchDeltaDeg: 0 });
    expect(surfaceCapture.release).toHaveBeenCalledWith(1);
    expect(fireCapture.release).toHaveBeenCalledWith(2);

    // No listener may change state after dispose.
    dispatchPointer(surface, 'pointerdown', { pointerId: 3 });
    dispatchPointer(fireButton, 'pointerdown', { pointerId: 4 });
    dispatchPointer(surface, 'pointermove', { pointerId: 3, clientX: 40, clientY: 0 });
    window.dispatchEvent(new Event('blur'));
    window.dispatchEvent(new Event('orientationchange'));
    window.dispatchEvent(new Event('resize'));
    setDocumentHidden(true);
    document.dispatchEvent(new Event('visibilitychange'));

    expect(ctrl().isAimContact()).toBe(false);
    expect(ctrl().isManualFireHeld()).toBe(false);
    expect(ctrl().getDebug()).toEqual({
      pointerType: 'none',
      aiming: false,
      manualFireHeld: false,
      aimPointerId: null,
      firePointerId: null,
    });
    expect(onDisarm).not.toHaveBeenCalled();

    expect(() => ctrl().dispose()).not.toThrow();
    expect(surfaceCapture.release).toHaveBeenCalledTimes(1);
    expect(fireCapture.release).toHaveBeenCalledTimes(1);
  });

  it('tolerates missing capture methods when disposing', () => {
    dispatchPointer(surface, 'pointerdown', { pointerId: 1 });
    Object.defineProperty(surface, 'releasePointerCapture', {
      value: undefined,
      configurable: true,
    });

    expect(() => ctrl().dispose()).not.toThrow();
    expect(ctrl().isAimContact()).toBe(false);
    expect(surfaceCapture.release).not.toHaveBeenCalled();
  });

  it('works when setPointerCapture is unavailable', () => {
    Object.defineProperty(surface, 'setPointerCapture', {
      value: undefined,
      configurable: true,
    });

    expect(() =>
      dispatchPointer(surface, 'pointerdown', { pointerId: 1, clientX: 0, clientY: 0 }),
    ).not.toThrow();
    expect(ctrl().isAimContact()).toBe(true);
    expect(surfaceCapture.set).not.toHaveBeenCalled();

    dispatchPointer(surface, 'pointermove', { pointerId: 1, clientX: 40, clientY: 0 });
    expectDelta(ctrl().consumeAimDelta(), 16.5, 0);
    expect(() => ctrl().reset()).not.toThrow();
    expect(ctrl().isAimContact()).toBe(false);
  });

  it('sets touch-action defensively without overwriting authored CSS', () => {
    expect(surface.style.touchAction).toBe('none');
    expect(fireButton.style.touchAction).toBe('none');

    const authoredSurface = document.createElement('canvas');
    authoredSurface.style.touchAction = 'pan-y';
    const autoButton = document.createElement('button');
    autoButton.style.touchAction = 'auto';
    const second = createPointerController({
      surface: authoredSurface,
      fireButton: autoButton,
      isInputEnabled: () => true,
      getMapping: () => ({ shortSidePx: 400, touchSensitivity: 1 }),
    });
    try {
      expect(authoredSurface.style.touchAction).toBe('pan-y');
      expect(autoButton.style.touchAction).toBe('none');
    } finally {
      second.dispose();
    }
  });

  it('isolates state between controller instances', () => {
    const otherSurface = document.createElement('canvas');
    const otherFireButton = document.createElement('button');
    const otherSurfaceCapture = stubPointerCapture(otherSurface);
    const otherFireCapture = stubPointerCapture(otherFireButton);
    const other = createPointerController({
      surface: otherSurface,
      fireButton: otherFireButton,
      isInputEnabled: () => true,
      getMapping: () => ({ shortSidePx: 400, touchSensitivity: 1 }),
    });

    try {
      dispatchPointer(otherSurface, 'pointerdown', { pointerId: 10 });
      expect(other.isAimContact()).toBe(true);
      expect(otherSurfaceCapture.set).toHaveBeenCalledWith(10);
      expect(ctrl().isAimContact()).toBe(false);

      dispatchPointer(surface, 'pointerdown', { pointerId: 1 });
      expect(ctrl().isAimContact()).toBe(true);
      expect(other.isAimContact()).toBe(true);

      other.reset();
      expect(other.isAimContact()).toBe(false);
      expect(ctrl().isAimContact()).toBe(true);
      expect(otherFireCapture.set).not.toHaveBeenCalled();
    } finally {
      other.dispose();
    }
  });
});
