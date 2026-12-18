import type { AimMode, FireMode, SensorPermission, SensorState, SensorStatus } from '../controls/types';

/**
 * P0 WP3 contract — accessible DOM HUD + debug overlay.
 * Replace this stub with the real implementation; keep exported names/signatures and required
 * data-testid/data-hud attributes stable. Lead wires these callbacks in src/app/app.ts.
 */
export type SessionPhase = 'idle' | 'running' | 'paused' | 'portrait';

export interface HudDebugInfo {
  fps: number;
  frameMsP50: number;
  frameMsP95: number;
  drawCalls: number;
  triangles: number;
  pointerType: string;
  aimingContact: boolean;
  manualFireHeld: boolean;
  aiming: boolean;
  fireIntent: boolean;
  sensorPermission: SensorPermission;
  sensorState: SensorState;
  sensorSampleRateHz: number;
  sensorValidSamples: number;
  sensorLastAgeMs: number | null;
  sensorCalibrated: boolean;
  yawDeg: number;
  pitchDeg: number;
}

export interface HudModel {
  phase: SessionPhase;
  aimMode: AimMode;
  fireMode: FireMode;
  sensor: SensorStatus;
  yawDeg: number;
  pitchDeg: number;
  touchSensitivity: number;
  motionSensitivity: number;
  hybridSensitivity: number;
  fireIntent: boolean;
  aiming: boolean;
  notice: string | null;
  reducedMotion: boolean;
  debugVisible: boolean;
  debug: HudDebugInfo;
  gameVersion?: string;
  contentSummary?: string;
}

export interface HudCallbacks {
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onRestart: () => void;
  onAimModeChange: (mode: AimMode) => void;
  onFireModeChange: (mode: FireMode) => void;
  onEnableMotion: () => void;
  onCalibrate: () => void;
  onSensitivityChange: (kind: 'touch' | 'motion' | 'hybrid', value: number) => void;
  onReducedMotionChange: (on: boolean) => void;
  onDebugVisibleChange: (visible: boolean) => void;
}

export interface Hud {
  update(model: HudModel): void;
  getFireButton(): HTMLElement;
  dispose(): void;
}

export function createHud(root: HTMLElement, _callbacks: HudCallbacks): Hud {
  const fireButton = document.createElement('button');
  fireButton.type = 'button';
  fireButton.dataset.testid = 'fire-button';
  fireButton.dataset.hud = '';
  fireButton.textContent = 'FIRE';
  root.appendChild(fireButton);
  return {
    update: () => {},
    getFireButton: () => fireButton,
    dispose: () => {
      root.replaceChildren();
    },
  };
}
