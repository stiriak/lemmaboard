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
  },
  projects: [
    // Logs in once and saves the cookie (tests/e2e/login.setup.ts); the others start logged in.
    { name: 'setup', testMatch: /login\.setup\.ts/ },
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], storageState: 'test-results/.auth/admin.json' },
      dependencies: ['setup'],
    },
    {
      name: 'webkit-ipad',
      use: { ...devices['iPad Pro 11 landscape'], storageState: 'test-results/.auth/admin.json' },
      dependencies: ['setup'],
    },
  ],
  webServer: {
    command: 'pnpm --filter @lemmaboard/web build && node apps/server/src/testing/memory-server.ts',
    url: `http://localhost:${port}/api/health`,
    env: { PORT: String(port) },
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
