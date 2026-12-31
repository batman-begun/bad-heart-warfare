import { expect, test } from '@playwright/test';
import {
  APP_BASE_URL,
  boundingBoxOrThrow,
  dragOnCanvas,
  expectHitTestable,
  expectNoRuntimeProblems,
  expectNotActionable,
  pointerCenter,
  readAiming,
  readDebugNumber,
  readFireIntent,
  readFireMode,
  switchToManualFire,
  waitForAnimationFrames,
  watchRuntimeProblems,
} from './helpers';

/**
 * P0 control testbed E2E — frozen DOM contract in docs/P0-PLAN.md.
 *
 * These tests exercise the desktop pointer/keyboard paths in Chromium and WebKit (including an
 * emulated small landscape viewport). They do NOT prove physical-device sensor, haptic or PWA
 * behavior; those remain NOT_RUN until real QA/owner device evidence exists.
 */

const DEBUG_READOUT_IDS = [
  'debug-fps',
  'debug-yaw',
  'debug-pitch',
  'debug-sensor-state',
  'debug-fire-intent',
  'debug-pointer-type',
  'debug-aiming',
  'debug-sensor-rate',
  'debug-samples',
] as const;

const LAYOUT_VIEWPORTS = [
  { width: 1280, height: 720 },
  { width: 844, height: 390 },
  { width: 667, height: 375 },
] as const;

test.describe('P0 control testbed', () => {
  test('boots to Idle menu with content summary and no runtime errors', async ({ page }) => {
    const problems = watchRuntimeProblems(page);
    await page.goto('/');

    await expect(page).toHaveTitle(/Bad Heart/);
    await expect(page.getByTestId('phase-label')).toHaveText('Idle');
    await expect(page.getByTestId('start-button')).toBeVisible();
    await expect(page.getByTestId('start-button')).toBeEnabled();
    await expect(page.getByTestId('pause-button')).toBeHidden();
    await expect(page.getByTestId('resume-button')).toBeHidden();
    await expect(page.getByTestId('restart-button')).toBeHidden();
    await expect(page.getByTestId('fire-button')).toBeHidden();
    await expect(page.getByTestId('fire-indicator')).toBeHidden();
    await expect(page.getByTestId('debug-overlay')).toBeHidden();
    await expect(page.getByTestId('portrait-overlay')).toBeHidden();
    await expect(page.getByTestId('arena-canvas')).toBeVisible();

    const summary = page.getByTestId('content-summary');
    await expect(summary).toBeVisible();
    await expect(summary).toContainText(/\b24\b/);
    await expect(summary).toContainText(/\b6\b/);
    await expect(summary).toContainText(/\b10\b/);

    await expect
      .poll(() => readFireMode(page), { message: 'default fire mode should be Auto' })
      .toBe('auto');

    expectNoRuntimeProblems(problems);
  });

  test('start shows debug readouts and Auto canvas drag aims and fires only while held', async ({
    page,
  }) => {
    const problems = watchRuntimeProblems(page);
    await page.goto('/');
    const phase = page.getByTestId('phase-label');
    const fireIndicator = page.getByTestId('fire-indicator');
    const fireButton = page.getByTestId('fire-button');

    await page.getByTestId('start-button').click();
    await expect(phase).toHaveText('Running');
    await expect(page.getByTestId('start-button')).toBeHidden();
    await expect(page.getByTestId('pause-button')).toBeVisible();
    await expect(page.getByTestId('debug-overlay')).toBeHidden();
    await expect(fireButton).toBeHidden();
    await expect(fireIndicator).toBeHidden();

    await page.getByTestId('debug-toggle').click();
    await expect(page.getByTestId('debug-overlay')).toBeVisible();
    for (const id of DEBUG_READOUT_IDS) {
      await expect(page.getByTestId(id), `${id} readout should be visible`).toBeVisible();
    }
    await expect.poll(() => readDebugNumber(page, 'debug-fps')).toBeGreaterThanOrEqual(0);
    expect(await readFireIntent(page), 'no fire intent before input').toBe(false);
    expect(await readAiming(page), 'not aiming before input').toBe(false);
    await expect(page.getByTestId('debug-sensor-state')).not.toHaveText('');
    await expect(page.getByTestId('debug-pointer-type')).not.toHaveText('');
    await expect(page.getByTestId('debug-sensor-rate')).not.toHaveText('');
    await expect(page.getByTestId('debug-samples')).not.toHaveText('');

    const yawBefore = await readDebugNumber(page, 'debug-yaw');
    const pitchBefore = await readDebugNumber(page, 'debug-pitch');
    expect(Math.abs(yawBefore), 'initial yaw should be 0').toBeLessThanOrEqual(0.2);
    expect(Math.abs(pitchBefore), 'initial pitch should be 0').toBeLessThanOrEqual(0.2);

    // Auto + touch/mouse contact on canvas + running + valid reticle => fire intent while held.
    await dragOnCanvas(page, {
      dx: 120,
      dy: 0,
      steps: 8,
      beforeRelease: async () => {
        await expect(fireIndicator, 'fire indicator visible during Auto hold').toBeVisible();
        await expect.poll(() => readFireIntent(page)).toBe(true);
        await expect.poll(() => readAiming(page)).toBe(true);
      },
    });
    await expect(fireIndicator, 'fire indicator hidden after release').toBeHidden();
    await expect.poll(() => readFireIntent(page)).toBe(false);
    await expect.poll(() => readAiming(page)).toBe(false);
    await expect
      .poll(() => readDebugNumber(page, 'debug-yaw'), { message: 'drag right increases yaw' })
      .toBeGreaterThan(yawBefore + 0.5);
    const yawAfterDrag = await readDebugNumber(page, 'debug-yaw');
    expect(yawAfterDrag, 'yaw stays wrapped in [0,360)').toBeLessThan(360);

    // Starting a canvas drag in Auto must not toggle phase, fire mode or buttons.
    await expect(phase).toHaveText('Running');
    await expect(fireButton).toBeHidden();
    await expect(page.getByTestId('start-button')).toBeHidden();
    await expect(page.getByTestId('pause-button')).toBeVisible();
    await expect
      .poll(() => readFireMode(page), { message: 'drag must not change fire mode' })
      .toBe('auto');

    // Vertical drag up increases pitch (positive pitch looks up).
    const pitchBeforeVertical = await readDebugNumber(page, 'debug-pitch');
    await dragOnCanvas(page, { dx: 0, dy: -80, steps: 8 });
    await expect
      .poll(() => readDebugNumber(page, 'debug-pitch'), { message: 'drag up increases pitch' })
      .toBeGreaterThan(pitchBeforeVertical + 0.5);
    await expect(fireIndicator).toBeHidden();
    await expect.poll(() => readFireIntent(page)).toBe(false);

    expectNoRuntimeProblems(problems);
  });

  test('Manual fires via FIRE hold and Space, and canvas drag never auto fires', async ({
    page,
  }) => {
    const problems = watchRuntimeProblems(page);
    await page.goto('/');
    const phase = page.getByTestId('phase-label');
    const fireIndicator = page.getByTestId('fire-indicator');
    const fireButton = page.getByTestId('fire-button');

    await page.getByTestId('start-button').click();
    await expect(phase).toHaveText('Running');
    await page.getByTestId('debug-toggle').click();
    await expect(page.getByTestId('debug-overlay')).toBeVisible();

    await switchToManualFire(page);
    await expect(fireButton).toBeVisible();
    await expect(fireButton).toBeEnabled();

    // Hold FIRE with the pointer: fires while held, camera must not nudge.
    const yawBeforeFire = await readDebugNumber(page, 'debug-yaw');
    const fireCenter = await pointerCenter(fireButton, 'fire-button');
    await page.mouse.move(fireCenter.x, fireCenter.y);
    await page.mouse.down();
    await expect(fireIndicator, 'fire indicator visible while FIRE held').toBeVisible();
    await expect.poll(() => readFireIntent(page)).toBe(true);
    await waitForAnimationFrames(page, 2);
    const yawDuringFire = await readDebugNumber(page, 'debug-yaw');
    expect(
      Math.abs(yawDuringFire - yawBeforeFire),
      'pressing FIRE must not nudge aim',
    ).toBeLessThanOrEqual(0.2);
    await page.mouse.up();
    await expect(fireIndicator, 'fire indicator hidden after FIRE release').toBeHidden();
    await expect.poll(() => readFireIntent(page)).toBe(false);

    // Dragging the canvas in Manual aims but must never fire.
    const yawBeforeDrag = await readDebugNumber(page, 'debug-yaw');
    await dragOnCanvas(page, {
      dx: 90,
      dy: 0,
      steps: 6,
      afterStep: async () => {
        await expect(fireIndicator, 'Manual canvas drag must not show fire indicator').toBeHidden();
        await expect.poll(() => readFireIntent(page)).toBe(false);
      },
    });
    await expect
      .poll(() => readDebugNumber(page, 'debug-yaw'), { message: 'Manual drag still aims' })
      .toBeGreaterThan(yawBeforeDrag + 0.5);
    await expect(fireIndicator).toBeHidden();
    await expect.poll(() => readFireIntent(page)).toBe(false);
    await expect
      .poll(() => readFireMode(page), { message: 'canvas drag must not toggle fire mode' })
      .toBe('manual');
    await expect(fireButton).toBeVisible();

    // Space on a focused HUD control activates that control and never fires.
    const debugToggle = page.getByTestId('debug-toggle');
    await debugToggle.focus();
    await page.keyboard.press('Space');
    await expect(fireIndicator, 'Space on focused button must not fire').toBeHidden();
    await expect(page.getByTestId('debug-overlay')).toBeHidden();
    await page.keyboard.press('Space');
    await expect(page.getByTestId('debug-overlay')).toBeVisible();
    await expect(fireIndicator, 'Space on focused button must not fire').toBeHidden();
    await expect.poll(() => readFireIntent(page)).toBe(false);

    // Keyboard Space hold in Manual (blur controls so Space does not activate a focused button).
    await page.evaluate(() => {
      const active = document.activeElement;
      if (active instanceof HTMLElement) active.blur();
    });
    await page.keyboard.down('Space');
    await expect(fireIndicator, 'fire indicator visible while Space held').toBeVisible();
    await expect.poll(() => readFireIntent(page)).toBe(true);
    await page.keyboard.up('Space');
    await expect(fireIndicator, 'fire indicator hidden after Space release').toBeHidden();
    await expect.poll(() => readFireIntent(page)).toBe(false);
    await expect.poll(() => readFireMode(page)).toBe('manual');
    await expect(fireButton).toBeVisible();

    // Leaving Manual hides FIRE while still running.
    await page.getByTestId('fire-mode-toggle').click();
    await expect.poll(() => readFireMode(page)).toBe('auto');
    await expect(fireButton).toBeHidden();
    await expect(phase).toHaveText('Running');

    expectNoRuntimeProblems(problems);
  });

  test('Escape pause while FIRE is held clears intent and resume requires a new press', async ({
    page,
  }) => {
    const problems = watchRuntimeProblems(page);
    await page.goto('/');
    const phase = page.getByTestId('phase-label');
    const fireIndicator = page.getByTestId('fire-indicator');
    const fireButton = page.getByTestId('fire-button');

    await page.getByTestId('start-button').click();
    await expect(phase).toHaveText('Running');
    await page.getByTestId('debug-toggle').click();
    await expect(page.getByTestId('debug-overlay')).toBeVisible();
    await switchToManualFire(page);

    // Press and hold FIRE, keep holding while Escape pauses.
    const center = await pointerCenter(fireButton, 'fire-button');
    await page.mouse.move(center.x, center.y);
    await page.mouse.down();
    await expect(fireIndicator).toBeVisible();
    await expect.poll(() => readFireIntent(page)).toBe(true);

    await page.keyboard.press('Escape');
    await expect(phase).toHaveText('Paused');
    await expect(page.getByTestId('resume-button')).toBeVisible();
    await expect(page.getByTestId('restart-button')).toBeVisible();
    await expect(page.getByTestId('pause-button')).toBeHidden();
    await expect(fireButton, 'FIRE hidden while paused').toBeHidden();
    await expect(fireIndicator, 'fire indicator hidden while paused').toBeHidden();
    await expect.poll(() => readFireIntent(page)).toBe(false);

    // Release the pointer while still paused, then resume.
    await page.mouse.up();
    await page.getByTestId('resume-button').click();
    await expect(phase).toHaveText('Running');
    await expect(fireButton).toBeVisible();
    await waitForAnimationFrames(page, 4);
    await expect(fireIndicator, 'no ghost fire after resume').toBeHidden();
    await expect.poll(() => readFireIntent(page)).toBe(false);

    // Only a new explicit press fires again.
    const centerAfterResume = await pointerCenter(fireButton, 'fire-button');
    await page.mouse.move(centerAfterResume.x, centerAfterResume.y);
    await page.mouse.down();
    await expect(fireIndicator).toBeVisible();
    await expect.poll(() => readFireIntent(page)).toBe(true);
    await page.mouse.up();
    await expect(fireIndicator).toBeHidden();
    await expect.poll(() => readFireIntent(page)).toBe(false);

    expectNoRuntimeProblems(problems);
  });

  test('pause button gates aim and restart resets yaw and pitch to zero', async ({ page }) => {
    const problems = watchRuntimeProblems(page);
    await page.goto('/');
    const phase = page.getByTestId('phase-label');
    const fireIndicator = page.getByTestId('fire-indicator');
    const yaw = (): Promise<number> => readDebugNumber(page, 'debug-yaw');
    const pitch = (): Promise<number> => readDebugNumber(page, 'debug-pitch');

    await page.getByTestId('start-button').click();
    await expect(phase).toHaveText('Running');
    await page.getByTestId('debug-toggle').click();
    await expect(page.getByTestId('debug-overlay')).toBeVisible();

    // Diagonal drag: right increases yaw, up increases pitch.
    await dragOnCanvas(page, { dx: 100, dy: -70, steps: 7 });
    await expect.poll(yaw, { message: 'yaw > 0 after drag right' }).toBeGreaterThan(0.5);
    await expect.poll(pitch, { message: 'pitch > 0 after drag up' }).toBeGreaterThan(0.5);

    await page.getByTestId('pause-button').click();
    await expect(phase).toHaveText('Paused');
    await expect(page.getByTestId('resume-button')).toBeVisible();
    await expect(page.getByTestId('restart-button')).toBeVisible();
    await expect(page.getByTestId('pause-button')).toBeHidden();
    await expect(fireIndicator).toBeHidden();
    await expect.poll(() => readFireIntent(page)).toBe(false);

    // Aim input while paused must not move the camera.
    const yawPaused = await yaw();
    const pitchPaused = await pitch();
    await dragOnCanvas(page, {
      dx: 80,
      dy: -60,
      steps: 6,
      startFraction: { x: 0.25, y: 0.7 },
    });
    await waitForAnimationFrames(page, 3);
    expect(
      Math.abs((await yaw()) - yawPaused),
      'paused drag must not change yaw',
    ).toBeLessThanOrEqual(0.2);
    expect(
      Math.abs((await pitch()) - pitchPaused),
      'paused drag must not change pitch',
    ).toBeLessThanOrEqual(0.2);
    await expect(fireIndicator).toBeHidden();

    // Restart from paused returns to Running and resets aim to zero.
    await page.getByTestId('restart-button').click();
    await expect(phase).toHaveText('Running');
    await expect(page.getByTestId('pause-button')).toBeVisible();
    await expect(page.getByTestId('start-button')).toBeHidden();
    await expect(page.getByTestId('resume-button')).toBeHidden();
    await expect(page.getByTestId('restart-button')).toBeHidden();
    await expect
      .poll(async () => Math.abs(await yaw()), { message: 'restart resets yaw to 0' })
      .toBeLessThanOrEqual(0.2);
    await expect
      .poll(async () => Math.abs(await pitch()), { message: 'restart resets pitch to 0' })
      .toBeLessThanOrEqual(0.2);
    await expect.poll(() => readFireIntent(page)).toBe(false);
    await expect(fireIndicator).toBeHidden();

    expectNoRuntimeProblems(problems);
  });

  test('portrait viewport pauses and requires explicit resume after returning to landscape', async ({
    page,
  }) => {
    const problems = watchRuntimeProblems(page);
    const landscape = page.viewportSize();
    if (!landscape) throw new Error('project must define a landscape viewport');
    const phase = page.getByTestId('phase-label');
    const portraitOverlay = page.getByTestId('portrait-overlay');
    const fireIndicator = page.getByTestId('fire-indicator');

    await page.goto('/');
    await expect(portraitOverlay).toBeHidden();
    await page.getByTestId('start-button').click();
    await expect(phase).toHaveText('Running');
    await page.getByTestId('debug-toggle').click();
    await expect(page.getByTestId('debug-overlay')).toBeVisible();

    // Rotate to portrait: overlay, portrait phase, no fire, pause/resume not actionable.
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(portraitOverlay).toBeVisible();
    await expect(phase).toHaveText('Portrait');
    await expect(fireIndicator).toBeHidden();
    await expect(page.getByTestId('fire-button')).toBeHidden();
    await expectNotActionable(page.getByTestId('pause-button'));
    await expectNotActionable(page.getByTestId('resume-button'));
    await expect.poll(() => readFireIntent(page)).toBe(false);

    // Back to landscape: overlay gone, paused until explicit resume.
    await page.setViewportSize(landscape);
    await expect(portraitOverlay).toBeHidden();
    await expect(phase).toHaveText('Paused');
    await expect(page.getByTestId('resume-button')).toBeVisible();
    await expect(page.getByTestId('resume-button')).toBeEnabled();
    await expect(page.getByTestId('restart-button')).toBeVisible();
    await expect(fireIndicator).toBeHidden();
    await expect.poll(() => readFireIntent(page)).toBe(false);

    await page.getByTestId('resume-button').click();
    await expect(phase).toHaveText('Running');
    await expect(portraitOverlay).toBeHidden();
    await expect(page.getByTestId('fire-button')).toBeHidden();
    await waitForAnimationFrames(page, 4);
    await expect(fireIndicator, 'no fire after explicit resume').toBeHidden();
    await expect.poll(() => readFireIntent(page)).toBe(false);

    expectNoRuntimeProblems(problems);
  });

  test('unsupported DeviceOrientation falls back immediately to Touch with notice and keeps Auto fire', async ({
    page,
  }) => {
    test.setTimeout(20_000);
    await page.addInitScript(() => {
      Object.defineProperty(window, 'DeviceOrientationEvent', {
        value: undefined,
        configurable: true,
        writable: true,
      });
    });
    const problems = watchRuntimeProblems(page);
    await page.goto('/');

    const notice = page.getByTestId('notice');
    const touchMode = page.getByTestId('mode-touch');
    const motionMode = page.getByTestId('mode-motion');
    const fireButton = page.getByTestId('fire-button');

    await motionMode.click();
    await expect(page.getByTestId('sensor-panel')).toBeVisible();
    const enableMotion = page.getByTestId('enable-motion-button');
    await expect(enableMotion).toBeVisible();
    await expect(enableMotion).toBeEnabled();
    await enableMotion.click();

    // Unsupported capability must fall back immediately (no 2 s no-sample timer).
    await expect(notice, 'fallback notice appears immediately').toBeVisible({ timeout: 1_800 });
    await expect(notice).toContainText(/touch/i);
    await expect(touchMode).toHaveAttribute('aria-pressed', 'true');
    await expect(motionMode).not.toHaveAttribute('aria-pressed', 'true');

    await page.getByTestId('debug-toggle').click();
    await expect(page.getByTestId('debug-overlay')).toBeVisible();
    await expect(page.getByTestId('debug-sensor-state')).toContainText(/unsupported|off/i);
    await expect.poll(() => readFireIntent(page)).toBe(false);

    // Fire mode is unaffected by the sensor fallback (still Auto).
    await page.getByTestId('start-button').click();
    await expect(page.getByTestId('phase-label')).toHaveText('Running');
    await expect(fireButton).toBeHidden();
    await expect
      .poll(() => readFireMode(page), { message: 'fallback preserves Auto fire mode' })
      .toBe('auto');
    await expect(touchMode).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(() => readFireIntent(page)).toBe(false);

    expectNoRuntimeProblems(problems);
  });

  test('WebGL2 failure shows a clickable fatal fallback whose Retry reloads the app', async ({
    page,
  }) => {
    const problems = watchRuntimeProblems(page);
    await page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (
        this: HTMLCanvasElement,
        type: string,
        ...args: unknown[]
      ) {
        if (type === 'webgl2') return null;
        return Reflect.apply(original, this, [type, ...args]);
      } as typeof HTMLCanvasElement.prototype.getContext;
      const count = Number(sessionStorage.getItem('__p0BootCount') ?? '0') + 1;
      sessionStorage.setItem('__p0BootCount', String(count));
    });
    await page.goto('/');

    const fatal = page.getByTestId('fatal-error');
    await expect(fatal).toBeVisible();
    await expect(fatal).toContainText('WebGL2 is required');
    await expect(fatal).toContainText('hardware acceleration');
    await expect(page.getByTestId('phase-label')).toHaveCount(0);

    const retry = fatal.getByRole('button', { name: 'Retry' });
    await expect(retry).toBeVisible();
    // A real pointer click proves the panel overrides #ui-root pointer-events:none.
    await retry.click();
    await expect(fatal).toBeVisible();
    await expect
      .poll(() => page.evaluate(() => Number(sessionStorage.getItem('__p0BootCount') ?? '0')))
      .toBeGreaterThanOrEqual(2);

    expectNoRuntimeProblems(problems);
  });

  test('layout has no page scroll and keeps controls in safe viewport across landscape sizes', async ({
    browser,
  }) => {
    test.slow();

    for (const viewport of LAYOUT_VIEWPORTS) {
      const label = `${viewport.width}x${viewport.height}`;
      const context = await browser.newContext({
        baseURL: APP_BASE_URL,
        viewport: { width: viewport.width, height: viewport.height },
      });
      try {
        const page = await context.newPage();
        const problems = watchRuntimeProblems(page);
        await page.goto('/');
        const phase = page.getByTestId('phase-label');
        await expect(phase, `phase at ${label}`).toHaveText('Idle');
        await expect(page.getByTestId('portrait-overlay')).toBeHidden();

        await page.getByTestId('start-button').click();
        await expect(phase).toHaveText('Running');
        await page.getByTestId('fire-mode-toggle').click();
        await expect
          .poll(() => readFireMode(page), { message: `Manual toggle at ${label}` })
          .toBe('manual');
        const fireButton = page.getByTestId('fire-button');
        await expect(fireButton).toBeVisible();
        await expect(fireButton).toBeEnabled();

        // No page scroll/overflow while running in manual mode.
        const metrics = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          scrollHeight: document.documentElement.scrollHeight,
          innerWidth: window.innerWidth,
          innerHeight: window.innerHeight,
          scrollX: window.scrollX,
          scrollY: window.scrollY,
        }));
        expect(metrics.innerWidth, `innerWidth at ${label}`).toBe(viewport.width);
        expect(metrics.innerHeight, `innerHeight at ${label}`).toBe(viewport.height);
        expect(metrics.scrollWidth, `horizontal overflow at ${label}`).toBeLessThanOrEqual(
          metrics.innerWidth,
        );
        expect(metrics.scrollHeight, `vertical overflow at ${label}`).toBeLessThanOrEqual(
          metrics.innerHeight,
        );
        expect(metrics.scrollX, `scrollX at ${label}`).toBe(0);
        expect(metrics.scrollY, `scrollY at ${label}`).toBe(0);

        const canvas = page.getByTestId('arena-canvas');
        await expect(canvas).toBeVisible();
        const canvasBox = await canvas.boundingBox();
        expect(canvasBox?.width ?? 0, `canvas width at ${label}`).toBeGreaterThan(0);
        expect(canvasBox?.height ?? 0, `canvas height at ${label}`).toBeGreaterThan(0);

        // Top bar + mode controls + FIRE are visible, inside the viewport and hit-testable.
        for (const testId of [
          'pause-button',
          'fire-mode-toggle',
          'debug-toggle',
          'mode-touch',
          'mode-motion',
          'mode-hybrid',
          'fire-button',
        ]) {
          await expectHitTestable(page.getByTestId(testId), `${testId} at ${label}`);
        }

        // FIRE sits bottom-right inside the safe area and fully within the viewport.
        const box = await boundingBoxOrThrow(fireButton, `fire-button at ${label}`);
        const eps = 0.5;
        expect(box.x, `FIRE left edge at ${label}`).toBeGreaterThanOrEqual(-eps);
        expect(box.y, `FIRE top edge at ${label}`).toBeGreaterThanOrEqual(-eps);
        expect(box.x + box.width, `FIRE right edge at ${label}`).toBeLessThanOrEqual(
          viewport.width + eps,
        );
        expect(box.y + box.height, `FIRE bottom edge at ${label}`).toBeLessThanOrEqual(
          viewport.height + eps,
        );
        expect(
          box.x + box.width,
          `FIRE right edge near right margin at ${label}`,
        ).toBeGreaterThanOrEqual(viewport.width - 260);
        expect(
          box.y + box.height,
          `FIRE bottom edge near bottom margin at ${label}`,
        ).toBeGreaterThanOrEqual(viewport.height - 200);

        expectNoRuntimeProblems(problems);
      } finally {
        await context.close();
      }
    }
  });
});
