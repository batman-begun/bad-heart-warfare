import type {
  AimMode,
  FireMode,
  SensorPermission,
  SensorState,
  SensorStatus,
} from '../controls/types';

/**
 * P0 WP3 — accessible DOM HUD + debug overlay.
 *
 * The HUD is a pure presentation layer: it renders exactly the `HudModel` passed to
 * `update(model)` and emits intents through `HudCallbacks`. It owns no gameplay state,
 * never touches the canvas and never binds pointer handlers to the fire button (the
 * pointer adapter from WP1 binds to `getFireButton()` directly).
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

const PHASE_TEXT: Record<SessionPhase, string> = {
  idle: 'Idle',
  running: 'Running',
  paused: 'Paused',
  portrait: 'Portrait',
};

const DEBUG_WRITE_INTERVAL_MS = 100;

interface RangeControl {
  input: HTMLInputElement;
  output: HTMLOutputElement;
}

function nowMs(): number {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function formatFixed(value: number, digits: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return safe.toFixed(digits);
}

function formatCount(value: number): string {
  const safe = Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
  return safe >= 1000 ? `${(safe / 1000).toFixed(1)}k` : String(safe);
}

function defaultSensorMessage(sensor: SensorStatus): string {
  if (sensor.state === 'requesting') return 'Requesting motion sensor permission…';
  if (sensor.state === 'active') return 'Motion sensor active. Tilt to aim.';
  if (sensor.state === 'stale') return 'Motion sensor data is stale. Recalibrate to continue.';
  if (sensor.permission === 'denied') return 'Motion permission was denied. Touch aim still works.';
  if (sensor.permission === 'unsupported')
    return 'Motion sensors are unavailable here. Touch aim still works.';
  if (sensor.state === 'waiting') return 'Hold comfortably, then tap Calibrate.';
  return 'Enable motion to aim by tilting, or keep using touch.';
}

function setText(element: Element, text: string): void {
  if (element.textContent !== text) {
    element.textContent = text;
  }
}

function setHidden(element: HTMLElement, hidden: boolean): void {
  if (element.hidden !== hidden) {
    element.hidden = hidden;
  }
}

function setDisabled(element: HTMLButtonElement | HTMLInputElement, disabled: boolean): void {
  if (element.disabled !== disabled) {
    element.disabled = disabled;
  }
}

function setAttr(element: Element, name: string, value: string): void {
  if (element.getAttribute(name) !== value) {
    element.setAttribute(name, value);
  }
}

function setClass(element: Element, name: string, enabled: boolean): void {
  if (element.classList.contains(name) !== enabled) {
    element.classList.toggle(name, enabled);
  }
}

function makeElement<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  if (className) element.className = className;
  return element;
}

function makeButton(testId: string, label: string, className = 'hud-btn'): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.dataset.testid = testId;
  button.dataset.hud = '';
  button.textContent = label;
  return button;
}

function makeDebugLine(testId: string): HTMLDivElement {
  const line = document.createElement('div');
  line.className = 'debug-line';
  line.dataset.testid = testId;
  return line;
}

function initialSensor(): SensorStatus {
  return {
    permission: 'unknown',
    state: 'off',
    sampleRateHz: 0,
    validSamples: 0,
    lastSampleAgeMs: null,
    calibrated: false,
    message: '',
  };
}

function initialModel(): HudModel {
  return {
    phase: 'idle',
    aimMode: 'touch',
    fireMode: 'auto',
    sensor: initialSensor(),
    yawDeg: 0,
    pitchDeg: 0,
    touchSensitivity: 1,
    motionSensitivity: 1,
    hybridSensitivity: 0.75,
    fireIntent: false,
    aiming: false,
    notice: null,
    reducedMotion: false,
    debugVisible: false,
    debug: {
      fps: 0,
      frameMsP50: 0,
      frameMsP95: 0,
      drawCalls: 0,
      triangles: 0,
      pointerType: 'none',
      aimingContact: false,
      manualFireHeld: false,
      aiming: false,
      fireIntent: false,
      sensorPermission: 'unknown',
      sensorState: 'off',
      sensorSampleRateHz: 0,
      sensorValidSamples: 0,
      sensorLastAgeMs: null,
      sensorCalibrated: false,
      yawDeg: 0,
      pitchDeg: 0,
    },
  };
}

export function createHud(root: HTMLElement, callbacks: HudCallbacks): Hud {
  root.replaceChildren();
  setClass(root, 'hud-root', true);

  // ---------------------------------------------------------------------------
  // DOM construction (once; update() only mutates text/attributes/hidden).
  // ---------------------------------------------------------------------------
  const hud = makeElement('div', 'hud');
  hud.dataset.phase = 'idle';
  const hudMain = makeElement('div', 'hud-main');
  hud.appendChild(hudMain);

  const top = makeElement('header', 'hud-top');
  hudMain.appendChild(top);

  const brand = makeElement('div', 'brand');
  const brandTitle = makeElement('span', 'brand-title');
  brandTitle.textContent = 'BAD HEART: WARFARE';
  const brandSub = makeElement('span', 'brand-sub');
  brandSub.textContent = 'CONTROL TESTBED';
  brand.append(brandTitle, brandSub);
  top.appendChild(brand);

  const phaseCluster = makeElement('div', 'phase-cluster');
  const phaseLabel = makeElement('span', 'phase-label');
  phaseLabel.dataset.testid = 'phase-label';
  phaseLabel.dataset.phase = 'idle';
  phaseLabel.textContent = 'Idle';
  const contentSummary = makeElement('span', 'content-summary');
  contentSummary.dataset.testid = 'content-summary';
  contentSummary.hidden = true;
  phaseCluster.append(phaseLabel, contentSummary);
  top.appendChild(phaseCluster);

  const phaseActions = makeElement('div', 'phase-actions');
  const startButton = makeButton('start-button', 'Start', 'hud-btn hud-btn-primary');
  const pauseButton = makeButton('pause-button', 'Pause');
  const resumeButton = makeButton('resume-button', 'Resume', 'hud-btn hud-btn-primary');
  const restartButton = makeButton('restart-button', 'Restart');
  phaseActions.append(startButton, pauseButton, resumeButton, restartButton);
  top.appendChild(phaseActions);

  const fireModeToggle = makeButton('fire-mode-toggle', 'FIRE: AUTO', 'hud-btn fire-mode-toggle');
  fireModeToggle.setAttribute('aria-label', 'Fire mode: auto. Switch to manual fire.');
  top.appendChild(fireModeToggle);

  const debugToggle = makeButton('debug-toggle', 'Debug: off', 'hud-btn debug-toggle');
  debugToggle.setAttribute('aria-label', 'Debug overlay');
  debugToggle.setAttribute('aria-pressed', 'false');
  top.appendChild(debugToggle);

  const tuning = document.createElement('details');
  tuning.className = 'tuning';
  const tuningSummary = document.createElement('summary');
  tuningSummary.dataset.hud = '';
  tuningSummary.textContent = 'Tuning';
  tuning.appendChild(tuningSummary);
  const tuningBody = makeElement('div', 'tuning-body');
  tuningBody.dataset.hud = '';
  tuning.appendChild(tuningBody);
  top.appendChild(tuning);

  function makeRangeControl(
    testId: string,
    label: string,
    min: number,
    max: number,
    step: number,
  ): RangeControl {
    const row = document.createElement('label');
    row.className = 'tuning-row';
    const labelText = makeElement('span', 'tuning-label');
    labelText.textContent = label;
    const output = document.createElement('output');
    output.className = 'tuning-value';
    output.textContent = min.toFixed(2);
    const input = document.createElement('input');
    input.type = 'range';
    input.dataset.testid = testId;
    input.dataset.hud = '';
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);
    input.value = String(min);
    row.append(labelText, output, input);
    tuningBody.appendChild(row);
    return { input, output };
  }

  const touchRange = makeRangeControl('touch-sensitivity', 'Touch sensitivity', 0.4, 2.5, 0.05);
  const motionRange = makeRangeControl('motion-sensitivity', 'Motion sensitivity', 0.4, 2.0, 0.05);
  const hybridRange = makeRangeControl('hybrid-sensitivity', 'Hybrid fine aim', 0.25, 1.5, 0.05);

  const reducedRow = document.createElement('label');
  reducedRow.className = 'tuning-row tuning-check';
  const reducedInput = document.createElement('input');
  reducedInput.type = 'checkbox';
  reducedInput.dataset.testid = 'reduced-motion-toggle';
  reducedInput.dataset.hud = '';
  const reducedText = makeElement('span', 'tuning-label');
  reducedText.textContent = 'Reduced motion';
  reducedRow.append(reducedInput, reducedText);
  tuningBody.appendChild(reducedRow);

  const versionLabel = makeElement('span', 'tuning-version');
  versionLabel.hidden = true;
  tuningBody.appendChild(versionLabel);

  const left = makeElement('aside', 'hud-left');
  hudMain.appendChild(left);

  const modeGroup = makeElement('div', 'mode-group');
  modeGroup.setAttribute('role', 'group');
  modeGroup.setAttribute('aria-label', 'Aim mode');
  const modeButtons: Record<AimMode, HTMLButtonElement> = {
    touch: makeButton('mode-touch', 'Touch', 'mode-btn'),
    motion: makeButton('mode-motion', 'Motion', 'mode-btn'),
    hybrid: makeButton('mode-hybrid', 'Hybrid', 'mode-btn'),
  };
  for (const mode of ['touch', 'motion', 'hybrid'] as const) {
    const button = modeButtons[mode];
    button.setAttribute('aria-pressed', 'false');
    modeGroup.appendChild(button);
  }
  left.appendChild(modeGroup);

  const sensorPanel = makeElement('section', 'sensor-panel');
  sensorPanel.dataset.testid = 'sensor-panel';
  sensorPanel.hidden = true;
  const sensorMessage = makeElement('p', 'sensor-message');
  sensorMessage.dataset.testid = 'sensor-message';
  const sensorActions = makeElement('div', 'sensor-actions');
  const enableMotionButton = makeButton('enable-motion-button', 'Enable motion', 'sensor-btn');
  const calibrateButton = makeButton('calibrate-button', 'Calibrate', 'sensor-btn');
  sensorActions.append(enableMotionButton, calibrateButton);
  sensorPanel.append(sensorMessage, sensorActions);
  left.appendChild(sensorPanel);

  const reticle = makeElement('div', 'reticle');
  reticle.setAttribute('aria-hidden', 'true');
  hudMain.appendChild(reticle);

  const fireIndicator = makeElement('div', 'fire-indicator');
  fireIndicator.dataset.testid = 'fire-indicator';
  fireIndicator.textContent = 'FIRE INTENT';
  fireIndicator.hidden = true;
  hudMain.appendChild(fireIndicator);

  const notice = makeElement('div', 'notice');
  notice.dataset.testid = 'notice';
  notice.setAttribute('role', 'status');
  notice.setAttribute('aria-live', 'polite');
  notice.hidden = true;
  hudMain.appendChild(notice);

  const fireButton = makeButton('fire-button', 'FIRE', 'fire-button');
  fireButton.setAttribute('aria-label', 'Fire weapon');
  fireButton.tabIndex = -1;
  fireButton.hidden = true;
  fireButton.disabled = true;
  hudMain.appendChild(fireButton);

  const debugOverlay = makeElement('aside', 'debug-overlay');
  debugOverlay.dataset.testid = 'debug-overlay';
  debugOverlay.hidden = true;
  const debugTitle = makeElement('div', 'debug-title');
  debugTitle.textContent = 'DIAGNOSTICS';
  const debugFps = makeDebugLine('debug-fps');
  const debugRender = makeDebugLine('debug-render');
  const debugYaw = makeDebugLine('debug-yaw');
  const debugPitch = makeDebugLine('debug-pitch');
  const debugSensorState = makeDebugLine('debug-sensor-state');
  const debugSensorRate = makeDebugLine('debug-sensor-rate');
  const debugSamples = makeDebugLine('debug-samples');
  const debugFireIntent = makeDebugLine('debug-fire-intent');
  const debugPointerType = makeDebugLine('debug-pointer-type');
  const debugAiming = makeDebugLine('debug-aiming');
  const debugReduced = makeDebugLine('debug-reduced-motion');
  debugOverlay.append(
    debugTitle,
    debugFps,
    debugRender,
    debugYaw,
    debugPitch,
    debugSensorState,
    debugSensorRate,
    debugSamples,
    debugFireIntent,
    debugPointerType,
    debugAiming,
    debugReduced,
  );
  hudMain.appendChild(debugOverlay);

  const portraitOverlay = makeElement('div', 'portrait-overlay');
  portraitOverlay.dataset.testid = 'portrait-overlay';
  portraitOverlay.setAttribute('role', 'alert');
  portraitOverlay.setAttribute('aria-live', 'assertive');
  portraitOverlay.hidden = true;
  const portraitCard = makeElement('div', 'portrait-card');
  const portraitIcon = makeElement('div', 'portrait-icon');
  portraitIcon.setAttribute('aria-hidden', 'true');
  const portraitText = makeElement('p', 'portrait-text');
  portraitText.textContent = 'Rotate device to landscape';
  portraitCard.append(portraitIcon, portraitText);
  portraitOverlay.appendChild(portraitCard);
  hud.appendChild(portraitOverlay);

  root.appendChild(hud);

  // ---------------------------------------------------------------------------
  // Listeners (bound once; removed in dispose()).
  // ---------------------------------------------------------------------------
  const listenerCleanups: Array<() => void> = [];
  function listen(target: EventTarget, type: string, handler: EventListener): void {
    target.addEventListener(type, handler);
    listenerCleanups.push(() => target.removeEventListener(type, handler));
  }

  const draggingSliders = new Set<HTMLInputElement>();

  function clearDragging(): void {
    draggingSliders.clear();
  }

  listen(startButton, 'click', () => callbacks.onStart());
  listen(pauseButton, 'click', () => callbacks.onPause());
  listen(resumeButton, 'click', () => callbacks.onResume());
  listen(restartButton, 'click', () => callbacks.onRestart());

  listen(modeButtons.touch, 'click', () => callbacks.onAimModeChange('touch'));
  listen(modeButtons.motion, 'click', () => callbacks.onAimModeChange('motion'));
  listen(modeButtons.hybrid, 'click', () => callbacks.onAimModeChange('hybrid'));

  listen(fireModeToggle, 'click', () => {
    const currentMode = current?.fireMode ?? 'auto';
    callbacks.onFireModeChange(currentMode === 'auto' ? 'manual' : 'auto');
  });

  listen(enableMotionButton, 'click', () => callbacks.onEnableMotion());
  listen(calibrateButton, 'click', () => callbacks.onCalibrate());

  listen(debugToggle, 'click', () => {
    callbacks.onDebugVisibleChange(!(current?.debugVisible ?? false));
  });

  function bindRange(kind: 'touch' | 'motion' | 'hybrid', control: RangeControl): void {
    listen(control.input, 'input', () => {
      const min = Number(control.input.min);
      const max = Number(control.input.max);
      const value = clampNumber(
        Number(control.input.value),
        Number.isFinite(min) ? min : 0,
        Number.isFinite(max) ? max : 1,
      );
      setText(control.output, value.toFixed(2));
      callbacks.onSensitivityChange(kind, value);
    });
    listen(control.input, 'pointerdown', () => draggingSliders.add(control.input));
    listen(control.input, 'pointerup', () => draggingSliders.delete(control.input));
    listen(control.input, 'pointercancel', () => draggingSliders.delete(control.input));
    listen(control.input, 'blur', () => draggingSliders.delete(control.input));
  }
  bindRange('touch', touchRange);
  bindRange('motion', motionRange);
  bindRange('hybrid', hybridRange);

  listen(reducedInput, 'change', () => callbacks.onReducedMotionChange(reducedInput.checked));
  if (typeof window !== 'undefined') {
    listen(window, 'pointerup', clearDragging);
    listen(window, 'pointercancel', clearDragging);
  }

  // ---------------------------------------------------------------------------
  // Model -> DOM.
  // ---------------------------------------------------------------------------
  let current: HudModel | null = null;
  let disposed = false;
  let debugWasVisible = false;
  let lastDebugWriteAt = Number.NEGATIVE_INFINITY;
  let lastDebugFireIntent: boolean | null = null;

  function writeDebug(model: HudModel): void {
    const debug = model.debug;
    setText(
      debugFps,
      `FPS ${formatFixed(debug.fps, 1)} · p50 ${formatFixed(debug.frameMsP50, 1)}ms · p95 ${formatFixed(debug.frameMsP95, 1)}ms`,
    );
    setText(
      debugRender,
      `Draws ${formatCount(debug.drawCalls)} · Tris ${formatCount(debug.triangles)}`,
    );
    setText(debugYaw, `Yaw ${formatFixed(debug.yawDeg, 1)}°`);
    setText(debugPitch, `Pitch ${formatFixed(debug.pitchDeg, 1)}°`);
    setText(debugSensorState, `Sensor ${debug.sensorState} (${debug.sensorPermission})`);
    setText(debugSensorRate, `Samples: ${formatFixed(debug.sensorSampleRateHz, 1)} Hz`);
    setText(debugSamples, `Valid samples: ${formatCount(debug.sensorValidSamples)}`);
    setText(debugFireIntent, `Fire intent: ${debug.fireIntent ? 'YES' : 'no'}`);
    setText(debugPointerType, `Pointer: ${debug.pointerType.trim() || 'none'}`);
    setText(debugAiming, `Aiming: ${debug.aiming ? 'yes' : 'no'}`);
    setText(debugReduced, `Reduced motion: ${model.reducedMotion ? 'on' : 'off'}`);
  }

  function syncRange(control: RangeControl, value: number): void {
    if (!Number.isFinite(value)) return;
    if (document.activeElement === control.input || draggingSliders.has(control.input)) return;
    const min = Number(control.input.min);
    const max = Number(control.input.max);
    const clamped = clampNumber(
      value,
      Number.isFinite(min) ? min : 0,
      Number.isFinite(max) ? max : 1,
    );
    if (Number(control.input.value) !== clamped) {
      control.input.value = String(clamped);
    }
    setText(control.output, clamped.toFixed(2));
  }

  function update(model: HudModel): void {
    if (disposed) return;
    current = model;

    const phase = model.phase;
    setText(phaseLabel, PHASE_TEXT[phase] ?? 'Idle');
    setAttr(phaseLabel, 'data-phase', phase);
    setAttr(hud, 'data-phase', phase);
    setClass(root, 'reduced-motion', model.reducedMotion);

    const idle = phase === 'idle';
    const running = phase === 'running';
    const paused = phase === 'paused';
    setHidden(startButton, !idle);
    setDisabled(startButton, !idle);
    setHidden(pauseButton, !running);
    setDisabled(pauseButton, !running);
    setHidden(resumeButton, !paused);
    setDisabled(resumeButton, !paused);
    setHidden(restartButton, !paused);
    setDisabled(restartButton, !paused);

    const autoFire = model.fireMode === 'auto';
    setText(fireModeToggle, autoFire ? 'FIRE: AUTO' : 'FIRE: MANUAL');
    setAttr(fireModeToggle, 'data-mode', model.fireMode);
    setAttr(
      fireModeToggle,
      'aria-label',
      autoFire
        ? 'Fire mode: auto. Switch to manual fire.'
        : 'Fire mode: manual. Switch to auto fire.',
    );

    for (const mode of ['touch', 'motion', 'hybrid'] as const) {
      setAttr(modeButtons[mode], 'aria-pressed', String(model.aimMode === mode));
    }

    const sensorVisible = model.aimMode !== 'touch';
    setHidden(sensorPanel, !sensorVisible);
    const sensor = model.sensor;
    const requesting = sensor.state === 'requesting';
    setText(sensorMessage, sensor.message.trim() || defaultSensorMessage(sensor));

    const enableVisible =
      sensorVisible &&
      (sensor.permission === 'unknown' ||
        sensor.state === 'off' ||
        sensor.state === 'denied' ||
        sensor.state === 'unsupported');
    setHidden(enableMotionButton, !enableVisible);
    setDisabled(enableMotionButton, !enableVisible || requesting);

    const calibrateVisible =
      sensorVisible &&
      sensor.permission === 'granted' &&
      (sensor.state === 'waiting' || sensor.state === 'stale');
    setHidden(calibrateButton, !calibrateVisible);
    setDisabled(calibrateButton, !calibrateVisible || requesting);
    setText(
      calibrateButton,
      sensor.calibrated || sensor.state === 'stale' ? 'Recalibrate' : 'Calibrate',
    );

    const fireEnabled = running && model.fireMode === 'manual';
    setHidden(fireButton, !fireEnabled);
    setDisabled(fireButton, !fireEnabled);

    setHidden(fireIndicator, !model.fireIntent);

    const noticeText = (model.notice ?? '').trim();
    setText(notice, noticeText);
    setHidden(notice, noticeText.length === 0);

    const portrait = phase === 'portrait';
    setHidden(portraitOverlay, !portrait);
    setClass(hud, 'is-portrait', portrait);
    if (hudMain.inert !== portrait) {
      hudMain.inert = portrait;
    }

    setAttr(debugToggle, 'aria-pressed', String(model.debugVisible));
    setText(debugToggle, model.debugVisible ? 'Debug: on' : 'Debug: off');

    if (!model.debugVisible) {
      setHidden(debugOverlay, true);
      debugWasVisible = false;
      lastDebugFireIntent = null;
    } else {
      setHidden(debugOverlay, false);
      const now = nowMs();
      const fireChanged = lastDebugFireIntent !== model.debug.fireIntent;
      if (!debugWasVisible || fireChanged || now - lastDebugWriteAt >= DEBUG_WRITE_INTERVAL_MS) {
        writeDebug(model);
        lastDebugWriteAt = now;
        lastDebugFireIntent = model.debug.fireIntent;
      }
      debugWasVisible = true;
    }

    const summary = (model.contentSummary ?? '').trim();
    setText(contentSummary, summary);
    setHidden(contentSummary, summary.length === 0);

    const version = (model.gameVersion ?? '').trim();
    setText(
      versionLabel,
      version && !version.toLowerCase().startsWith('v') ? `v${version}` : version,
    );
    setHidden(versionLabel, version.length === 0);

    syncRange(touchRange, model.touchSensitivity);
    syncRange(motionRange, model.motionSensitivity);
    syncRange(hybridRange, model.hybridSensitivity);
    if (reducedInput.checked !== model.reducedMotion) {
      reducedInput.checked = model.reducedMotion;
    }
  }

  function dispose(): void {
    if (disposed) return;
    disposed = true;
    for (const cleanup of listenerCleanups.splice(0)) {
      cleanup();
    }
    draggingSliders.clear();
    root.replaceChildren();
    setClass(root, 'hud-root', false);
    setClass(root, 'reduced-motion', false);
    current = null;
  }

  update(initialModel());

  return {
    update,
    getFireButton: () => fireButton,
    dispose,
  };
}
