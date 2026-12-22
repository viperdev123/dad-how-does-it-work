import { defineConfig } from '@playwright/test'

// PW_GPU=1 runs the installed Chrome with a real GPU (ANGLE/D3D11) instead of the software-rendered
// headless shell: far less CPU, but a browser window opens while the tests run.
const gpu = !!process.env.PW_GPU

export default defineConfig({
  testDir: 'e2e',
  webServer: {
    command: 'npm run dev -- --port 5173',
    url: 'http://localhost:5173',
    reuseExistingServer: true,
  },
  use: {
    baseURL: 'http://localhost:5173',
    ...(gpu
      ? {
          channel: 'chrome',
          headless: false,
          launchOptions: { args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] },
        }
      : {}),
  },
})
