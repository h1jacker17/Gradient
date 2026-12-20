import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  testMatch: "*.spec.ts",
  timeout: 150000,
  workers: 1,
  use: {
    channel: "chrome",
    baseURL: process.env.OPORA_URL || "http://127.0.0.1:8080",
    locale: "ru-RU",
    viewport: { width: 1440, height: 940 },
  },
});
