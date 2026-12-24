import { defineConfig, devices } from '@playwright/test';

/**
 * Default: UI and API tests against the app in mock mode (deterministic, offline,
 * free). Set LIVE=1 to run the smoke test against real OpenRouter models instead
 * (needs OPENROUTER_API_KEY in .env).
 */
const live = process.env.LIVE === '1';
const port = live ? 8790 : 8789;

export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: live ? '**/live.spec.ts' : '**/*.spec.ts',
  testIgnore: live ? [] : ['**/live.spec.ts'],
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  timeout: live ? 120_000 : 30_000,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `npm run build && tsx --env-file-if-exists=.env app/server/index.ts`,
    url: `http://127.0.0.1:${port}/api/health`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      NODE_ENV: 'production',
      API_PORT: String(port),
      ...(live ? {} : { MOCK_LLM: '1', MOCK_SLOW_DELAY_MS: '3000' }),
    },
  },
});
