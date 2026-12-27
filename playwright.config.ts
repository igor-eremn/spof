import { defineConfig } from "@playwright/test";

// Runs in the installed Chrome, the browser the PDF export is built for.
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000,
  fullyParallel: true,
  use: { baseURL: "http://localhost:4173/spof/", channel: "chrome", viewport: { width: 1440, height: 900 } },
  webServer: { command: "npm run build && npm run preview -- --port 4173 --strictPort", url: "http://localhost:4173/spof/", reuseExistingServer: false, timeout: 180_000 },
});
