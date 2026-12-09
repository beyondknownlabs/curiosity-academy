import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './tests',
  testMatch: '*.spec.ts',
  fullyParallel: false,
  workers: 1,
  use: {
    ...devices['iPhone 14'],
    browserName: 'chromium',
    userAgent: devices['iPhone 14'].userAgent,
    baseURL: 'http://127.0.0.1:4175/curiosity-academy/',
    launchOptions: process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {},
  },
  webServer: {
    command: 'node scripts/test-server.mjs',
    url: 'http://127.0.0.1:4175/curiosity-academy/',
    reuseExistingServer: !process.env.CI,
  },
})
