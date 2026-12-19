import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  // All tests share one seeded profile, so they must not run in parallel
  workers: 1,
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  use: {
    // Must go through Caddy
    baseURL: process.env.E2E_BASE_URL || 'https://localhost',
    ignoreHTTPSErrors: true,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  // The default viewport is 1280x720. At 1024px or less, modal rendering changes.
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
})
