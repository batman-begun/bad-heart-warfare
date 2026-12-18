import { MAX_DELTA_PER_FRAME_DEG, applyAimDelta, clampAimDelta } from './aim';
import {
  createPointerController,
  type DisarmReason,
  type PointerController,
  type PointerControllerOptions,
} from './pointer';
import { clampTouchSensitivity } from './pointer-math';
import {
  createSensorController,
  type SensorController,
  type SensorControllerOptions,
} from './sensor';
import { HYBRID_TUNING, MOTION_TUNING } from './sensor-math';
import type {
  AimMode,
  CalibrationResult,
  ControlSnapshot,
  ControlTuning,
  FireMode,
  SensorFrame,
  SensorPermission,
} from './types';

export interface ControlControllerOptions extends ControlTuning {
  /** Canvas that receives aim drags. */
  surface: HTMLElement;
  /** HUD manual-fire button (bound directly by the pointer adapter). */
  fireButton: HTMLElement;
  /**
   * P0 has no gameplay targeting; this hook defaults to true. P1 will gate fire on a valid
   * reticle without changing the controller contract.
   */
  isReticleValid?: () => boolean;
  onDisarmRequest?: (reason: DisarmReason) => void;
  /** Fired once when motion/hybrid must fall back to Touch (denied, unsupported, lost, error). */
  onSensorFallback?: (reason: string) => void;
  win?: Window;
  /** Test seams; production uses the real modules. */
  createPointer?: (options: PointerControllerOptions) => PointerController;
  createSensor?: (options: SensorControllerOptions) => SensorController;
}

export interface ControlController {
  setActive(active: boolean): void;
  update(dtS: number): void;
  setKeyboardFire(held: boolean): void;
  setAimMode(mode: AimMode): void;
  setFireMode(mode: FireMode): void;
  setTouchSensitivity(value: number): void;
  setMotionSensitivity(value: number): void;
  setHybridSensitivity(value: number): void;
  enableMotion(): Promise<SensorPermission>;
  calibrateMotion(): Promise<CalibrationResult>;
  resetAim(): void;
  getSnapshot(): ControlSnapshot;
  dispose(): void;
}

const FALLBACK_MESSAGES: Record<string, string> = {
  'permission-denied': 'Motion permission denied',
  unsupported: 'Motion sensing unavailable',
  'no-samples': 'No motion readings',
  'signal-lost': 'Motion signal lost',
  error: 'Motion setup failed',
};

export function createControlController(options: ControlControllerOptions): ControlController {
  const win = options.win ?? window;
  const makePointer = options.createPointer ?? createPointerController;
  const makeSensor = options.createSensor ?? createSensorController;
  const isReticleValid = options.isReticleValid ?? (() => true);

  let active = false;
  let aimMode: AimMode = options.aimMode;
  let fireMode: FireMode = options.fireMode;
  let touchSensitivity = clampTouchSensitivity(options.touchSensitivity);
  let motionSensitivity = clampMotion(
    options.motionSensitivity,
    MOTION_TUNING.motionSensitivityMin,
    MOTION_TUNING.motionSensitivityMax,
    1,
  );
  let hybridSensitivity = clampMotion(
    options.hybridSensitivity,
    HYBRID_TUNING.minGain,
    HYBRID_TUNING.maxGain,
    HYBRID_TUNING.defaultGain,
  );
  let yawDeg = 0;
  let pitchDeg = 0;
  let aiming = false;
  let fireIntent = false;
  let keyboardFire = false;
  let pendingFallback: string | null = null;

  const pointer = makePointer({
    surface: options.surface,
    fireButton: options.fireButton,
    isInputEnabled: () => active,
    getMapping: () => ({
      shortSidePx: Math.max(1, Math.min(win.innerWidth, win.innerHeight)),
      touchSensitivity,
    }),
    onDisarmRequest: options.onDisarmRequest,
  });

  const sensor = makeSensor({
    win,
    onFallback: (reason: string) => {
      pendingFallback = reason;
    },
  });

  if (aimMode !== 'touch') sensor.setMode(aimMode);
  sensor.setTuning({ motionSensitivity, hybridSensitivity });

  /** Drop held pointers/keys and transient fire state when mode/fallback invalidates input. */
  function resetInputForTransition(): void {
    pointer.reset();
    keyboardFire = false;
    aiming = false;
    fireIntent = false;
  }

  function fallbackToTouch(reason: string): void {
    aimMode = 'touch';
    sensor.suspend();
    resetInputForTransition();
    options.onSensorFallback?.(reason);
  }

  function flushFallback(): void {
    if (pendingFallback === null) return;
    const reason = pendingFallback;
    pendingFallback = null;
    fallbackToTouch(reason);
  }

  function applyAim(delta: { yawDeltaDeg: number; pitchDeltaDeg: number }): void {
    const clamped = clampAimDelta(delta, MAX_DELTA_PER_FRAME_DEG);
    const next = applyAimDelta(yawDeg, pitchDeg, clamped);
    yawDeg = next.yawDeg;
    pitchDeg = next.pitchDeg;
  }

  function computeFireIntent(
    sensorFrame: SensorFrame,
    sensorState: ControlSnapshot['sensorStatus']['state'],
  ): boolean {
    if (!active) return false;
    if (fireMode === 'manual') {
      return pointer.isManualFireHeld() || keyboardFire;
    }
    const reticleValid = isReticleValid();
    if (!reticleValid) return false;
    if (aimMode === 'touch') return pointer.isAimContact();
    if (aimMode === 'motion') return sensorFrame.active;
    // hybrid: stale sensor suppresses auto entirely; otherwise sensor auto or touch fallback.
    if (sensorState === 'stale') return false;
    if (sensorFrame.active) return true;
    return pointer.isAimContact();
  }

  return {
    setActive(nextActive: boolean): void {
      if (nextActive) {
        if (active) return;
        active = true;
        pointer.reset();
        keyboardFire = false;
        fireIntent = false;
        aiming = false;
        return;
      }
      active = false;
      pointer.reset();
      sensor.suspend();
      keyboardFire = false;
      fireIntent = false;
      aiming = false;
    },

    update(rawDtS: number): void {
      flushFallback();
      const dtS =
        Number.isFinite(rawDtS) && rawDtS > 0 ? Math.min(rawDtS, HYBRID_TUNING.maxSampleDtS) : 0;

      const pointerDelta = pointer.consumeAimDelta();
      const sensorFrame = sensor.update(dtS);
      const sensorStatus = sensor.getStatus();

      if (!active) {
        aiming = false;
        fireIntent = false;
        return;
      }

      if (aimMode === 'touch') {
        applyAim(pointerDelta);
      } else if (aimMode === 'motion') {
        applyAim({
          yawDeltaDeg: sensorFrame.motionYawRateDegS * dtS,
          pitchDeltaDeg: sensorFrame.motionPitchRateDegS * dtS,
        });
      } else {
        applyAim({
          yawDeltaDeg: pointerDelta.yawDeltaDeg + sensorFrame.hybridYawDeltaDeg,
          pitchDeltaDeg: pointerDelta.pitchDeltaDeg + sensorFrame.hybridPitchDeltaDeg,
        });
      }

      aiming =
        aimMode === 'touch'
          ? pointer.isAimContact()
          : aimMode === 'motion'
            ? sensorFrame.active
            : pointer.isAimContact() || sensorFrame.active;
      fireIntent = computeFireIntent(sensorFrame, sensorStatus.state);
    },

    setKeyboardFire(held: boolean): void {
      keyboardFire = held;
    },

    setAimMode(mode: AimMode): void {
      if (aimMode === mode) return;
      aimMode = mode;
      resetInputForTransition();
      if (mode === 'touch') {
        sensor.suspend();
      } else {
        sensor.setMode(mode);
      }
    },

    setFireMode(mode: FireMode): void {
      if (fireMode === mode) return;
      fireMode = mode;
      keyboardFire = false;
      fireIntent = false;
    },

    setTouchSensitivity(value: number): void {
      touchSensitivity = clampTouchSensitivity(value);
    },

    setMotionSensitivity(value: number): void {
      motionSensitivity = clampMotion(
        value,
        MOTION_TUNING.motionSensitivityMin,
        MOTION_TUNING.motionSensitivityMax,
        motionSensitivity,
      );
      sensor.setTuning({ motionSensitivity });
    },

    setHybridSensitivity(value: number): void {
      hybridSensitivity = clampMotion(
        value,
        HYBRID_TUNING.minGain,
        HYBRID_TUNING.maxGain,
        hybridSensitivity,
      );
      sensor.setTuning({ hybridSensitivity });
    },

    async enableMotion(): Promise<SensorPermission> {
      if (aimMode === 'touch') {
        // HUD should not expose Enable motion in Touch mode; do not touch sensor state.
        return 'unsupported';
      }
      sensor.setMode(aimMode);
      try {
        const permission = await sensor.enable();
        if (permission === 'denied' || permission === 'unsupported') {
          const reason = permission === 'denied' ? 'permission-denied' : 'unsupported';
          fallbackToTouch(reason);
        }
        return permission;
      } catch {
        fallbackToTouch('error');
        return 'unsupported';
      }
    },

    async calibrateMotion(): Promise<CalibrationResult> {
      if (aimMode === 'touch') return { ok: false, reason: 'not_enabled' };
      try {
        return await sensor.calibrate();
      } catch {
        return { ok: false, reason: 'error' };
      }
    },

    resetAim(): void {
      yawDeg = 0;
      pitchDeg = 0;
      resetInputForTransition();
    },

    getSnapshot(): ControlSnapshot {
      const pointerDebug = pointer.getDebug();
      return {
        aimMode,
        fireMode,
        yawDeg,
        pitchDeg,
        aiming,
        fireIntent,
        manualFireHeld: pointer.isManualFireHeld(),
        pointer: {
          pointerType: pointerDebug.pointerType,
          aimingContact: pointerDebug.aiming,
          manualFireHeld: pointerDebug.manualFireHeld,
          aimPointerId: pointerDebug.aimPointerId,
          firePointerId: pointerDebug.firePointerId,
        },
        sensorStatus: sensor.getStatus(),
        touchSensitivity,
        motionSensitivity,
        hybridSensitivity,
      };
    },

    dispose(): void {
      pointer.dispose();
      sensor.dispose();
    },
  };
}

function clampMotion(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

export function sensorFallbackMessage(reason: string): string {
  return FALLBACK_MESSAGES[reason] ?? 'Motion unavailable';
}
