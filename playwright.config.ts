import { defineConfig } from "@playwright/test";

const PORT = 3100;
export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  workers: 2,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [["list"]],
  outputDir: "test-results/run",
  use: { baseURL: `http://localhost:${PORT}`, channel: "chrome", locale: "en-US", trace: "off", actionTimeout: 20_000, navigationTimeout: 45_000 },
  projects: [{ name: "setup", testMatch: /auth\.setup\.ts/ }, { name: "chrome", dependencies: ["setup"] }],
  // Needs a production build first: npm run build
  webServer: {
    command: `npx tsx tests/e2e/prepare.ts && npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}/api/health`, timeout: 120_000, reuseExistingServer: false,
    env: { PGLITE_DIR: ".data/e2e", UPLOADS_DIR: ".data/e2e-uploads", DATABASE_URL: "", SITE_URL: `http://localhost:${PORT}`, RESEND_API_KEY: "", BLOB_READ_WRITE_TOKEN: "", IDRAM_REC_ACCOUNT: "", IDRAM_SECRET_KEY: "" },
  },
});
