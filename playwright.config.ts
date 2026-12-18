import { defineConfig, devices } from '@playwright/test';

/**
 * Playwright configuration for the P0 control testbed.
 *
 * - The app is served statically by the local Vite dev server only; no external network calls.
 * - `chromium-landscape-phone` is an emulated small landscape viewport in a desktop browser,
 *   NOT a physical device. Physical sensor/haptic/PWA evidence remains NOT_RUN (see
 *   verification/P0-EVIDENCE-FORMAT.md).
 */
export default defineConfig({
  testDir: './tests/e2e',
  outputDir: 'test-results',
  // Serialized workers/no retries keep software-WebGL headless runs deterministic and make
  // failures visible instead of masking flakes with retries.
  timeout: 45_000,
  expect: { timeout: 8_000 },
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: [
    ['list', { printSteps: false }],
    ['html', { outputFolder: 'playwright-report', open: 'never' }],
  ],
  use: {
    baseURL: 'http://127.0.0.1:5173',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
  },
  webServer: {
    command: 'npm run dev',
    url: 'http://127.0.0.1:5173',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    stdout: 'pipe',
    stderr: 'pipe',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1280, height: 720 },
      },
    },
    {
      name: 'webkit',
      use: {
        ...devices['Desktop Safari'],
        viewport: { width: 1280, height: 720 },
      },
    },
    {
      name: 'chromium-landscape-phone',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 844, height: 390 },
        hasTouch: true,
      },
    },
  ],
});
