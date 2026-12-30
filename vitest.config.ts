import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";
export default defineConfig({
  resolve: { alias: {
    "@": fileURLToPath(new URL("./src", import.meta.url)),
    "server-only": fileURLToPath(new URL("./tests/empty.ts", import.meta.url)),
  } },
  test: { include: ["tests/**/*.test.ts"], setupFiles: ["./tests/setup.ts"], env: { PGLITE_DIR: "memory", APP_SECRET: "test-secret-test-secret-test-secret" }, testTimeout: 30000, hookTimeout: 60000 },
});