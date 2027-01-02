import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  test: {
    environment: "node",
    globals: true,
    // Unit tests use their own deletion ledgers unless a test explicitly configures one.
    env: {
      INSTAGRAM_DELETION_LEDGER_URL: "",
      INSTAGRAM_REQUIRE_DELETION_LEDGER: "",
    },
    include: ["__tests__/**/*.test.ts"],
    exclude: ["node_modules", ".next", "mobile/**"],
    coverage: {
      provider: "v8",
      reporter: ["text", "html"],
      include: ["lib/**/*.ts", "app/api/**/*.ts"],
      exclude: ["**/__tests__/**", "**/*.test.ts", "**/node_modules/**"],
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "."),
    },
  },
});
