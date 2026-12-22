import { defineConfig } from '@playwright/test'

// `npm run thumbs` runs scripts/thumbs.ts with Playwright's runner, which already compiles TypeScript.
export default defineConfig({
  testDir: '.',
  testMatch: 'thumbs.ts',
  timeout: 300_000,
  workers: 1,
  reporter: 'list',
  use: { baseURL: 'http://localhost:5173', viewport: { width: 1200, height: 630 } },
  webServer: {
    command: 'npm run dev -- --port 5173',
    url: 'http://localhost:5173',
    reuseExistingServer: true,
  },
})
