import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/logging",
  fullyParallel: false,
  reporter: "line",
  workers: 1,
});
