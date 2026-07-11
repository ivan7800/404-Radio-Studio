// @ts-check
const { defineConfig, devices } = require('@playwright/test');
const systemChromium = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || process.env.CHROME_BIN;

module.exports = defineConfig({
  testDir: './tests',
  timeout: 20000,
  fullyParallel: true,
  reporter: [['list']],
  webServer: {
    // Servidor estático simple, sin dependencias extra: sirve el repo tal
    // cual se serviría desde GitHub Pages (sin build, sin backend).
    command: 'python3 -m http.server 4173',
    url: 'http://127.0.0.1:4173/index.html',
    reuseExistingServer: !process.env.CI,
    timeout: 10000
  },
  use: {
    baseURL: 'http://127.0.0.1:4173',
    trace: 'retain-on-failure',
    launchOptions: systemChromium ? { executablePath: systemChromium, args: ['--no-sandbox', '--disable-dev-shm-usage'] } : undefined
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } }
  ]
});
