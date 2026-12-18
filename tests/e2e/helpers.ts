import { expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

/**
 * Shared helpers for the P0 control testbed E2E specs.
 *
 * These helpers only rely on the frozen DOM contract (docs/P0-PLAN.md):
 * data-testids, hidden/visible gating, and the debug overlay readouts.
 */

export const APP_BASE_URL = 'http://127.0.0.1:5173';

export interface RuntimeProblems {
  consoleErrors: string[];
  pageErrors: string[];
  failedRequests: string[];
  externalRequests: string[];
}

/**
 * `index.html` has no favicon link, so browsers may request `/favicon.ico` and receive a 404.
 * That single same-origin 404 is tolerated (both the response and the browser console message);
 * every other console error, page error, failed request or cross-origin request is recorded.
 */
function isAllowedFaviconUrl(url: string, appOrigin: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.origin === appOrigin && parsed.pathname === '/favicon.ico';
  } catch {
    return false;
  }
}

/** Attach listeners BEFORE `page.goto()`; call `expectNoRuntimeProblems` at the end of the test. */
export function watchRuntimeProblems(
  page: Page,
  appOrigin: string = APP_BASE_URL,
): RuntimeProblems {
  const problems: RuntimeProblems = {
    consoleErrors: [],
    pageErrors: [],
    failedRequests: [],
    externalRequests: [],
  };

  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    const text = message.text();
    if (isAllowedFaviconUrl(message.location().url, appOrigin)) return;
    if (/favicon\.ico/i.test(text)) return;
    problems.consoleErrors.push(text);
  });

  page.on('pageerror', (error) => {
    problems.pageErrors.push(error.stack ?? error.message);
  });

  page.on('requestfailed', (request) => {
    const url = request.url();
    if (isAllowedFaviconUrl(url, appOrigin)) return;
    const reason = request.failure()?.errorText ?? 'unknown failure';
    problems.failedRequests.push(`${request.method()} ${url} (${reason})`);
  });

  page.on('response', (response) => {
    if (response.status() < 400) return;
    const url = response.url();
    if (isAllowedFaviconUrl(url, appOrigin)) return;
    problems.failedRequests.push(`HTTP ${response.status()} ${response.request().method()} ${url}`);
  });

  page.on('request', (request) => {
    const url = request.url();
    if (!/^https?:\/\//i.test(url)) return;
    let origin: string;
    try {
      origin = new URL(url).origin;
    } catch {
      problems.externalRequests.push(url);
      return;
    }
    if (origin !== appOrigin) problems.externalRequests.push(url);
  });

  return problems;
}

export function expectNoRuntimeProblems(problems: RuntimeProblems): void {
  expect(problems.pageErrors, 'uncaught page errors').toEqual([]);
  expect(problems.consoleErrors, 'console errors (favicon 404 tolerated)').toEqual([]);
  expect(problems.failedRequests, 'failed or >=400 same-origin requests').toEqual([]);
  expect(problems.externalRequests, 'cross-origin network requests').toEqual([]);
}

/** Read the first signed decimal number from a debug readout, e.g. "Yaw 12.4°" -> 12.4. */
export async function readDebugNumber(page: Page, testId: string): Promise<number> {
  const text = (await page.getByTestId(testId).textContent()) ?? '';
  const match = /[+-]?\d+(?:\.\d+)?/.exec(text);
  if (!match) throw new Error(`No number found in ${testId} readout: "${text}"`);
  return Number.parseFloat(match[0]);
}

/**
 * Parse a boolean debug readout. Handles the contract readouts such as
 * "Fire intent: YES", "Fire intent: no", "Aiming: yes" and plain "yes"/"no".
 */
export function parseOnOff(text: string, label: string): boolean {
  const normalized = text.trim().toLowerCase();
  const colon = normalized.lastIndexOf(':');
  const tail = colon >= 0 ? normalized.slice(colon + 1).trim() : normalized;
  const on = /\b(yes|true|on|active|held|firing)\b/.test(tail);
  const off = /\b(no|false|off|inactive|idle|none|released)\b/.test(tail);
  if (on !== off) return on;
  throw new Error(`Cannot parse ${label} boolean readout: "${text}"`);
}

export async function readFireIntent(page: Page): Promise<boolean> {
  const text = (await page.getByTestId('debug-fire-intent').textContent()) ?? '';
  return parseOnOff(text, 'debug-fire-intent');
}

export async function readAiming(page: Page): Promise<boolean> {
  const text = (await page.getByTestId('debug-aiming').textContent()) ?? '';
  return parseOnOff(text, 'debug-aiming');
}

/**
 * Determine the current fire mode from the fire-mode toggle. Prefers an explicit
 * `data-fire-mode`/`data-mode` attribute (WP3 HUD exposes `data-mode`), then visible text, then
 * aria-label. Single-token text/aria such as "FIRE: AUTO"/"FIRE: MANUAL" is unambiguous; a label
 * that mentions both words (e.g. "Switch to manual fire") is treated as "unknown" so callers can
 * fall back to the behavioral contract (FIRE button visible only while running + manual).
 */
export async function readFireMode(page: Page): Promise<'auto' | 'manual' | 'unknown'> {
  return page.getByTestId('fire-mode-toggle').evaluate((el) => {
    const detect = (value: string): 'auto' | 'manual' | 'unknown' => {
      const hasManual = /manual/i.test(value);
      const hasAuto = /\bauto\b/i.test(value);
      if (hasManual && !hasAuto) return 'manual';
      if (hasAuto && !hasManual) return 'auto';
      return 'unknown';
    };
    const dataAttr = el.getAttribute('data-fire-mode') ?? el.getAttribute('data-mode') ?? '';
    const fromData = detect(dataAttr);
    if (fromData !== 'unknown') return fromData;
    const fromText = detect(el.textContent ?? '');
    if (fromText !== 'unknown') return fromText;
    return detect(el.getAttribute('aria-label') ?? '');
  });
}

/** Toggle Auto -> Manual and assert the contract state (FIRE visible only while running+manual). */
export async function switchToManualFire(page: Page): Promise<void> {
  const toggle = page.getByTestId('fire-mode-toggle');
  const fireButton = page.getByTestId('fire-button');
  await expect(fireButton).toBeHidden();
  await expect
    .poll(() => readFireMode(page), { message: 'default fire mode should be Auto' })
    .toBe('auto');
  await toggle.click();
  await expect(fireButton).toBeVisible();
  await expect(fireButton).toBeEnabled();
  await expect
    .poll(() => readFireMode(page), { message: 'fire-mode toggle should reflect Manual' })
    .toBe('manual');
}

export async function waitForAnimationFrames(page: Page, frames = 3): Promise<void> {
  await page.evaluate(
    (count) =>
      new Promise<void>((resolve) => {
        let remaining = count;
        const step = (): void => {
          remaining -= 1;
          if (remaining <= 0) resolve();
          else requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      }),
    frames,
  );
}

export interface DragOptions {
  dx: number;
  dy: number;
  steps?: number;
  /** Fraction of the canvas bounding box where the pointer starts (default: center). */
  startFraction?: { x: number; y: number };
  /** Runs while the pointer is still held, after every move step. */
  afterStep?: (step: number, totalSteps: number) => Promise<void>;
  /** Runs while the pointer is still held, after the last move step and before mouse.up(). */
  beforeRelease?: () => Promise<void>;
}

/**
 * Desktop mouse drag on the arena canvas using real pointer events. The default start point is
 * the canvas center, which also verifies that the HUD overlay lets pointer events reach the canvas
 * at the reticle (HUD root is pointer-events:none; only controls consume pointers).
 */
export async function dragOnCanvas(page: Page, options: DragOptions): Promise<void> {
  const box = await page.getByTestId('arena-canvas').boundingBox();
  if (!box) throw new Error('arena-canvas has no bounding box');
  const fraction = options.startFraction ?? { x: 0.5, y: 0.5 };
  const startX = box.x + box.width * fraction.x;
  const startY = box.y + box.height * fraction.y;
  const steps = options.steps ?? 8;
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  for (let step = 1; step <= steps; step += 1) {
    await page.mouse.move(
      startX + (options.dx * step) / steps,
      startY + (options.dy * step) / steps,
    );
    if (options.afterStep) await options.afterStep(step, steps);
  }
  if (options.beforeRelease) await options.beforeRelease();
  await page.mouse.up();
}

export async function boundingBoxOrThrow(
  locator: Locator,
  label: string,
): Promise<{ x: number; y: number; width: number; height: number }> {
  const box = await locator.boundingBox();
  if (!box) throw new Error(`${label} has no bounding box (not visible?)`);
  return box;
}

export async function pointerCenter(
  locator: Locator,
  label: string,
): Promise<{ x: number; y: number }> {
  const box = await boundingBoxOrThrow(locator, label);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/**
 * Assert a control is visible, fully inside the viewport, and is the actual hit-test target at its
 * center (not covered by the canvas or another overlay). This is a non-destructive "clickable" check.
 */
export async function expectHitTestable(locator: Locator, label: string): Promise<void> {
  await expect(locator, `${label} should be visible`).toBeVisible();
  const result = await locator.evaluate((el) => {
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return { ok: false, reason: 'zero-size bounding box' };
    }
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const inside =
      rect.left >= -0.5 && rect.top >= -0.5 && rect.right <= vw + 0.5 && rect.bottom <= vh + 0.5;
    if (!inside) {
      return {
        ok: false,
        reason: `outside viewport: rect=(${rect.left.toFixed(1)},${rect.top.toFixed(1)})-(${rect.right.toFixed(1)},${rect.bottom.toFixed(1)}) viewport=${vw}x${vh}`,
      };
    }
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const top = document.elementFromPoint(cx, cy);
    if (!top)
      return { ok: false, reason: `no element at hit point (${cx.toFixed(1)},${cy.toFixed(1)})` };
    if (top === el || el.contains(top)) return { ok: true, reason: '' };
    const topId = top.getAttribute('data-testid') ?? top.id ?? 'none';
    return {
      ok: false,
      reason: `covered at center by <${top.tagName.toLowerCase()}> testid/id=${topId}`,
    };
  });
  expect(
    result.ok,
    `${label} should be inside the viewport and hit-testable: ${result.reason}`,
  ).toBe(true);
}

/** Element is not actionable when hidden (or absent) or disabled. */
export async function expectNotActionable(locator: Locator): Promise<void> {
  if (await locator.isVisible()) {
    await expect(locator).toBeDisabled();
  } else {
    await expect(locator).toBeHidden();
  }
}
