import { defineConfig, devices } from '@playwright/test'

/** Built under node_modules, so a test run never touches dist. */
const OUT = 'node_modules/.qa/production'
const PORT = 4180

declare const process: { platform: string }

/** A Mac draws with its own GPU. Other machines, such as most CI, may have none, so they draw in software. */
const GL_ARGS =
  process.platform === 'darwin' ? ['--use-angle=metal'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']

export default defineConfig({
  testDir: 'tests',
  // Each page draws WebGL. More workers than this would starve each other.
  fullyParallel: true,
  workers: Math.max(1, Math.min(4, Math.floor(navigator.hardwareConcurrency / 3))),
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
    launchOptions: { args: GL_ARGS },
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    // Vite allows one preview per project. The bypass lets this one run beside yours.
    command: `npx vite build --outDir ${OUT} --logLevel error && npx vite preview --outDir ${OUT} --port ${PORT} --strictPort --bypass-lock`,
    port: PORT,
    reuseExistingServer: false,
  },
})
