// Settings for the browser tests in tests/e2e (`pnpm test:e2e`).
// Playwright builds the web app, starts the test server and drives real browsers:
// Chromium (Chrome, Edge, Android) and WebKit (the engine of Safari on the iPad).
import { defineConfig, devices } from '@playwright/test';

const port = 8199;

export default defineConfig({
  testDir: 'tests/e2e',
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://localhost:${port}`,
    trace: 'retain-on-failure',
    // No service worker, except in the tests about it (offline.spec.ts): with one, WebKit sends
    // the page's requests through it, and `page.route` (used to fake a bad connection) no
    // longer sees them.
    serviceWorkers: 'block',
  },
  projects: [
    // Log in once per browser, each as its own user (tests/e2e/login.setup.ts); the tests then
    // start logged in. The setups run in Chromium; the saved login works in WebKit too.
    {
      name: 'setup-chromium',
      testMatch: /login\.setup\.ts/,
      metadata: { forProject: 'chromium' },
    },
    {
      name: 'setup-webkit-ipad',
      testMatch: /login\.setup\.ts/,
      metadata: { forProject: 'webkit-ipad' },
    },
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], storageState: 'test-results/.auth/chromium.json' },
      dependencies: ['setup-chromium'],
    },
    {
      name: 'webkit-ipad',
      use: {
        ...devices['iPad Pro 11 landscape'],
        storageState: 'test-results/.auth/webkit-ipad.json',
      },
      dependencies: ['setup-webkit-ipad'],
    },
  ],
  webServer: {
    command: 'pnpm --filter @lemmaboard/web build && node apps/server/src/testing/memory-server.ts',
    url: `http://localhost:${port}/api/health`,
    env: { PORT: String(port), E2E_SCHOOLS: '1' },
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
