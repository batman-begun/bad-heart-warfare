import rawContent from '../../content/mvp.json';
import { parseGameContent, type GameContent } from '../content/loader';
import {
  createControlController,
  type ControlController,
  type ControlControllerOptions,
} from '../controls/controller';
import type { AimMode, FireMode } from '../controls/types';
import { WebGLUnavailableError, createArenaRenderer, type ArenaRenderer } from '../render/arena';
import {
  createHud,
  type Hud,
  type HudCallbacks,
  type HudDebugInfo,
  type HudModel,
  type SessionPhase,
} from '../ui/hud';
import {
  defaultsFromContent,
  getLocalStorage,
  loadSettings,
  saveSettings,
  type ControlSettings,
} from './settings';

export interface BootElements {
  canvas: HTMLCanvasElement;
  uiRoot: HTMLElement;
}

const FIXED_DT_S = 1 / 60;
const MAX_STEPS_PER_FRAME = 5;

export function boot(elements: BootElements): void {
  try {
    bootInternal(elements);
  } catch (error) {
    console.error('Control testbed boot failed', error);
    showFatal(elements.uiRoot, 'The control testbed failed to start.', [
      error instanceof Error ? error.message : 'Unknown error.',
      'Retry to reload the testbed.',
    ]);
  }
}

function bootInternal({ canvas, uiRoot }: BootElements): void {
  const parsed = parseGameContent(rawContent);
  if (!parsed.ok) {
    showFatal(uiRoot, 'Content validation failed', [
      `The canonical content file was rejected with ${parsed.errors.length} error(s):`,
      ...parsed.errors.slice(0, 8).map((error) => `${error.path}: ${error.message}`),
      ...(parsed.errors.length > 8 ? [`…and ${parsed.errors.length - 8} more.`] : []),
      'The testbed will not start with invalid content.',
    ]);
    return;
  }
  const content: GameContent = parsed.value;

  const storage = getLocalStorage(window);
  const defaults = defaultsFromContent(content.defaults);
  const settings: ControlSettings = loadSettings(storage, defaults);

  let hud: Hud | null = null;
  let renderer: ArenaRenderer | null = null;
  let controller: ControlController | null = null;
  let phase: SessionPhase = window.innerHeight > window.innerWidth ? 'portrait' : 'idle';
  let phaseBeforePortrait: 'idle' | 'paused' = 'idle';
  let notice: string | null = null;
  let visualTimeS = 0;
  let accumulator = 0;
  let lastFrameMs: number | null = null;
  let motionRequestPending = false;

  const callbacks: HudCallbacks = {
    onStart: () => startSession(),
    onPause: () => pauseSession('Paused. Tap Resume to continue.'),
    onResume: () => resumeSession(),
    onRestart: () => restartSession(),
    onAimModeChange: (mode) => changeAimMode(mode),
    onFireModeChange: (mode) => changeFireMode(mode),
    onEnableMotion: () => void enableMotion(),
    onCalibrate: () => void calibrateMotion(),
    onSensitivityChange: (kind, value) => changeSensitivity(kind, value),
    onReducedMotionChange: (on) => changeReducedMotion(on),
    onDebugVisibleChange: (visible) => changeDebugVisible(visible),
  };

  hud = createHud(uiRoot, callbacks);

  try {
    renderer = createArenaRenderer(canvas);
  } catch (error) {
    hud.dispose();
    if (error instanceof WebGLUnavailableError) {
      showFatal(uiRoot, 'WebGL2 is required', [
        error.message,
        'Use a current browser with hardware acceleration enabled, then retry.',
      ]);
    } else {
      showFatal(uiRoot, 'Renderer failed to start', [
        error instanceof Error ? error.message : 'Unknown renderer error.',
        'Retry to reload the testbed.',
      ]);
    }
    return;
  }
  renderer.setReducedMotion(settings.reducedMotion);

  const controllerOptions: ControlControllerOptions = {
    surface: canvas,
    fireButton: hud.getFireButton(),
    aimMode: settings.aimMode,
    fireMode: settings.fireMode,
    touchSensitivity: settings.touchSensitivity,
    motionSensitivity: settings.motionSensitivity,
    hybridSensitivity: settings.hybridSensitivity,
    onDisarmRequest: (reason) => handleDisarm(reason),
    onSensorFallback: (reason) => handleSensorFallback(reason),
  };
  controller = createControlController(controllerOptions);

  const appRenderer = renderer;
  const appHud = hud;
  const appController = controller;

  function persist(): void {
    saveSettings(storage, settings);
  }

  function blurActiveElement(): void {
    const active = document.activeElement;
    if (active instanceof HTMLElement && active !== document.body) active.blur();
  }

  function startSession(): void {
    if (phase !== 'idle') return;
    phase = 'running';
    appController.setActive(true);
    accumulator = 0;
    lastFrameMs = null;
    notice = null;
    blurActiveElement();
  }

  function pauseSession(message: string | null): void {
    if (phase !== 'running') return;
    phase = 'paused';
    appController.setActive(false);
    accumulator = 0;
    lastFrameMs = null;
    notice = message;
  }

  function resumeSession(): void {
    if (phase !== 'paused') return;
    phase = 'running';
    appController.setActive(true);
    accumulator = 0;
    lastFrameMs = null;
    notice = null;
    blurActiveElement();
  }

  function restartSession(): void {
    appController.setActive(false);
    appController.resetAim();
    phase = 'running';
    appController.setActive(true);
    visualTimeS = 0;
    accumulator = 0;
    lastFrameMs = null;
    notice = null;
    blurActiveElement();
  }

  function changeAimMode(mode: AimMode): void {
    settings.aimMode = mode;
    appController.setAimMode(mode);
    notice = null;
    persist();
    blurActiveElement();
  }

  function changeFireMode(mode: FireMode): void {
    settings.fireMode = mode;
    appController.setFireMode(mode);
    appController.setKeyboardFire(false);
    notice = null;
    persist();
    blurActiveElement();
  }

  async function enableMotion(): Promise<void> {
    if (motionRequestPending) return;
    motionRequestPending = true;
    notice = null;
    try {
      const permission = await appController.enableMotion();
      if (permission === 'granted') {
        notice = null;
      }
    } finally {
      motionRequestPending = false;
    }
  }

  async function calibrateMotion(): Promise<void> {
    notice = null;
    const result = await appController.calibrateMotion();
    if (result.ok) return;
    switch (result.reason) {
      case 'not_enabled':
        notice = 'Enable motion before calibrating.';
        break;
      case 'insufficient_samples':
        notice = 'Not enough motion readings — hold still and retry.';
        break;
      case 'unstable':
        notice = 'Calibration was unstable — hold still and retry.';
        break;
      case 'already_running':
        notice = 'Calibration is already in progress.';
        break;
      default:
        notice = 'Calibration failed — retry.';
        break;
    }
  }

  function changeSensitivity(kind: 'touch' | 'motion' | 'hybrid', value: number): void {
    if (kind === 'touch') {
      appController.setTouchSensitivity(value);
    } else if (kind === 'motion') {
      appController.setMotionSensitivity(value);
    } else {
      appController.setHybridSensitivity(value);
    }
    const snapshot = appController.getSnapshot();
    settings.touchSensitivity = snapshot.touchSensitivity;
    settings.motionSensitivity = snapshot.motionSensitivity;
    settings.hybridSensitivity = snapshot.hybridSensitivity;
    persist();
  }

  function changeReducedMotion(on: boolean): void {
    settings.reducedMotion = on;
    appRenderer.setReducedMotion(on);
    persist();
  }

  function changeDebugVisible(visible: boolean): void {
    settings.debugVisible = visible;
    persist();
  }

  function handleDisarm(reason: 'blur' | 'hidden' | 'orientation'): void {
    appController.setKeyboardFire(false);
    // A permission prompt can briefly blur the page; do not suspend an in-flight motion request.
    if (reason === 'blur' && motionRequestPending) return;
    if (phase === 'running') {
      const message =
        reason === 'blur'
          ? 'Paused: window lost focus. Tap Resume to continue.'
          : reason === 'hidden'
            ? 'Paused: page hidden. Tap Resume to continue.'
            : 'Paused: orientation changed. Tap Resume to continue.';
      pauseSession(message);
      return;
    }
    // Also stop any sensor stream while idle/paused (explicit re-enable required).
    appController.setActive(false);
  }

  function handleSensorFallback(reason: string): void {
    const snapshot = appController.getSnapshot();
    settings.aimMode = snapshot.aimMode;
    persist();
    const message =
      reason === 'permission-denied'
        ? 'Motion permission denied — using Touch controls.'
        : reason === 'unsupported'
          ? 'Motion sensing unavailable — using Touch controls.'
          : reason === 'no-samples'
            ? 'No motion readings — using Touch controls.'
            : reason === 'signal-lost'
              ? 'Motion signal lost — using Touch controls.'
              : 'Motion setup failed — using Touch controls.';
    if ((reason === 'no-samples' || reason === 'signal-lost') && phase === 'running') {
      pauseSession(`${message} Tap Resume to continue.`);
    } else {
      notice = message;
    }
  }

  function syncOrientation(): void {
    const portrait = window.innerHeight > window.innerWidth;
    if (portrait) {
      if (phase === 'portrait') return;
      if (phase === 'running') {
        phaseBeforePortrait = 'paused';
        pauseSession('Paused: rotate device to landscape.');
      } else {
        phaseBeforePortrait = phase === 'paused' ? 'paused' : 'idle';
      }
      phase = 'portrait';
      appController.setActive(false);
      return;
    }
    if (phase !== 'portrait') return;
    phase = phaseBeforePortrait;
    if (phase === 'paused') {
      notice = 'Rotated back to landscape. Tap Resume to continue.';
    }
  }

  function isEditableTarget(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    const tag = target.tagName.toLowerCase();
    return tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable;
  }

  /** Focused controls keep their native Space activation; Space only fires from non-control surfaces. */
  function isInteractiveTarget(target: EventTarget | null): boolean {
    if (!(target instanceof Element)) return false;
    return (
      target.closest(
        'button, a[href], summary, input, textarea, select, [role="button"], [contenteditable="true"], [tabindex]:not([tabindex="-1"])',
      ) !== null
    );
  }

  function onKeyDown(event: KeyboardEvent): void {
    if (isEditableTarget(event.target)) return;
    if (event.code === 'Escape') {
      if (phase === 'running') {
        event.preventDefault();
        pauseSession('Paused. Tap Resume to continue.');
      } else if (phase === 'paused') {
        event.preventDefault();
        resumeSession();
      }
      return;
    }
    if (
      event.code === 'Space' &&
      phase === 'running' &&
      settings.fireMode === 'manual' &&
      !isInteractiveTarget(event.target)
    ) {
      event.preventDefault();
      if (!event.repeat) appController.setKeyboardFire(true);
    }
  }

  function onKeyUp(event: KeyboardEvent): void {
    if (event.code === 'Space') appController.setKeyboardFire(false);
  }

  function onWindowBlur(): void {
    appController.setKeyboardFire(false);
    handleDisarm('blur');
  }

  function onVisibilityChange(): void {
    if (document.visibilityState === 'hidden') handleDisarm('hidden');
  }

  function buildModel(): HudModel {
    const snapshot = appController.getSnapshot();
    const stats = appRenderer.getStats();
    const sensor = snapshot.sensorStatus;
    const debug: HudDebugInfo = {
      fps: stats.fps,
      frameMsP50: stats.frameMsP50,
      frameMsP95: stats.frameMsP95,
      drawCalls: stats.drawCalls,
      triangles: stats.triangles,
      pointerType: snapshot.pointer.pointerType,
      aimingContact: snapshot.pointer.aimingContact,
      manualFireHeld: snapshot.pointer.manualFireHeld,
      aiming: snapshot.aiming,
      fireIntent: snapshot.fireIntent,
      sensorPermission: sensor.permission,
      sensorState: sensor.state,
      sensorSampleRateHz: sensor.sampleRateHz,
      sensorValidSamples: sensor.validSamples,
      sensorLastAgeMs: sensor.lastSampleAgeMs,
      sensorCalibrated: sensor.calibrated,
      yawDeg: snapshot.yawDeg,
      pitchDeg: snapshot.pitchDeg,
    };
    return {
      phase,
      aimMode: snapshot.aimMode,
      fireMode: snapshot.fireMode,
      sensor,
      yawDeg: snapshot.yawDeg,
      pitchDeg: snapshot.pitchDeg,
      touchSensitivity: snapshot.touchSensitivity,
      motionSensitivity: snapshot.motionSensitivity,
      hybridSensitivity: snapshot.hybridSensitivity,
      fireIntent: snapshot.fireIntent,
      aiming: snapshot.aiming,
      notice,
      reducedMotion: settings.reducedMotion,
      debugVisible: settings.debugVisible,
      debug,
      gameVersion: content.gameVersion,
      contentSummary: `${content.enemies.length} enemy types · ${content.weapons.length} weapons · ${content.supports.length} support · ${content.waves.length} waves`,
    };
  }

  function frame(timestampMs: number): void {
    const dtS =
      lastFrameMs === null ? 0 : Math.min(0.1, Math.max(0, (timestampMs - lastFrameMs) / 1000));
    lastFrameMs = timestampMs;

    if (phase === 'running') {
      accumulator += dtS;
      let steps = 0;
      while (accumulator >= FIXED_DT_S && steps < MAX_STEPS_PER_FRAME) {
        appController.update(FIXED_DT_S);
        visualTimeS += FIXED_DT_S;
        accumulator -= FIXED_DT_S;
        steps += 1;
      }
      if (steps === MAX_STEPS_PER_FRAME) accumulator = 0;
    } else {
      appController.update(0);
    }

    const snapshot = appController.getSnapshot();
    appRenderer.render({
      yawDeg: snapshot.yawDeg,
      pitchDeg: snapshot.pitchDeg,
      timeS: visualTimeS,
    });
    appHud.update(buildModel());
    window.requestAnimationFrame(frame);
  }

  window.addEventListener('keydown', onKeyDown, { capture: true });
  window.addEventListener('keyup', onKeyUp, { capture: true });
  window.addEventListener('blur', onWindowBlur);
  window.addEventListener('resize', syncOrientation);
  window.addEventListener('orientationchange', syncOrientation);
  document.addEventListener('visibilitychange', onVisibilityChange);

  syncOrientation();
  window.requestAnimationFrame(frame);
}

function showFatal(root: HTMLElement, title: string, lines: string[]): void {
  root.replaceChildren();
  const panel = document.createElement('div');
  panel.dataset.testid = 'fatal-error';
  panel.style.position = 'fixed';
  panel.style.inset = '0';
  panel.style.display = 'grid';
  panel.style.placeItems = 'center';
  panel.style.padding = '24px';
  panel.style.background = '#0b0f14';
  panel.style.color = '#e8eef5';
  panel.style.fontFamily = 'system-ui, -apple-system, sans-serif';
  panel.style.textAlign = 'center';
  panel.style.zIndex = '9999';
  // #ui-root disables pointer events for the HUD overlay; the fatal panel must stay clickable.
  panel.style.pointerEvents = 'auto';

  const content = document.createElement('div');
  content.style.maxWidth = '640px';
  const heading = document.createElement('h1');
  heading.style.fontSize = '20px';
  heading.style.margin = '0 0 12px';
  heading.textContent = title;
  content.appendChild(heading);
  for (const line of lines) {
    const paragraph = document.createElement('p');
    paragraph.style.margin = '6px 0';
    paragraph.style.lineHeight = '1.5';
    paragraph.textContent = line;
    content.appendChild(paragraph);
  }
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.textContent = 'Retry';
  retry.style.marginTop = '16px';
  retry.style.padding = '10px 18px';
  retry.style.font = 'inherit';
  retry.style.cursor = 'pointer';
  retry.addEventListener('click', () => window.location.reload());
  content.appendChild(retry);
  panel.appendChild(content);
  root.appendChild(panel);
}
