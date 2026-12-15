import { defineConfig, devices } from "@playwright/test";

// Browser E2E against the Vite dev server wired to the Firebase emulators.
// Run through `npm run test:e2e`, which starts auth/firestore/functions emulators
// with the isolated `demo-` project; nothing here can reach a real Firebase project.
const PORT = 4180;
const DEMO_PROJECT = "demo-curv-team-access";

export default defineConfig({
  testDir: "e2e",
  timeout: 90_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    acceptDownloads: true,
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        // Optional override for machines with a preinstalled Chromium.
        launchOptions: process.env.PLAYWRIGHT_CHROMIUM_PATH
          ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH }
          : undefined,
      },
    },
  ],
  webServer: {
    command: `npx vite --configLoader native --host 127.0.0.1 --port ${PORT} --strictPort`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: {
      // Placeholder config: the emulator branch in src/lib/firebase.ts only needs non-empty values.
      VITE_FIREBASE_API_KEY: "demo-key",
      VITE_FIREBASE_AUTH_DOMAIN: `${DEMO_PROJECT}.firebaseapp.com`,
      VITE_FIREBASE_PROJECT_ID: DEMO_PROJECT,
      VITE_FIREBASE_STORAGE_BUCKET: `${DEMO_PROJECT}.appspot.com`,
      VITE_FIREBASE_MESSAGING_SENDER_ID: "0",
      VITE_FIREBASE_APP_ID: "1:0:web:0",
      VITE_USE_FIREBASE_EMULATORS: "true",
    },
  },
});
