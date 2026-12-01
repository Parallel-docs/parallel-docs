import { defineConfig, devices } from '@playwright/test';

// BASE_URL permite lanzar las mismas pruebas contra otra copia (p. ej. el prototipo original).
const external = process.env.BASE_URL;

export default defineConfig({
  testDir: 'tests/e2e',
  testIgnore: external ? '**/pwa.spec.js' : undefined,
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  use: { baseURL: external || 'http://localhost:5173', viewport: { width: 1280, height: 800 } },
  webServer: external
    ? undefined
    : [
        {
          command: 'npm run dev -- --port 5173 --strictPort',
          url: 'http://localhost:5173',
          reuseExistingServer: true,
        },
        // La PWA solo existe en la versión compilada: se construye y se sirve aparte.
        {
          command: 'npm run build && npm run preview -- --port 4173 --strictPort',
          url: 'http://localhost:4173',
          reuseExistingServer: false,
          timeout: 120000,
        },
      ],
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
    { name: 'webkit', use: { ...devices['Desktop Safari'], viewport: { width: 1280, height: 800 } } },
  ],
});
