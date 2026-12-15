import { defineConfig } from '@playwright/test';

const browserName = process.env.FINMON_BROWSER === 'webkit' ? 'webkit' : 'chromium';
export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.spec.ts',
  timeout: 50000,
  expect: { timeout: 6000 },
  workers: 1,
  reporter: 'list',
  use: {
    browserName,
    launchOptions:
      browserName === 'webkit'
        ? { executablePath: process.env.WEBKIT_EXECUTABLE_PATH }
        : { args: ['--disable-dev-shm-usage'] },
    baseURL: process.env.FINMON_BASE_URL || 'http://127.0.0.1:3180',
    viewport: { width: 1440, height: 960 },
    locale: 'de-DE',
    timezoneId: 'Europe/Berlin',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
});
