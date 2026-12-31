import { existsSync } from "node:fs";
import path from "node:path";

import { defineConfig, devices } from "@playwright/test";
import { loadEnvConfig } from "@next/env";
import { TEST_PREVIEW_PUBLIC_KEY } from "./e2e/preview-login-key";

// Same environment as the app (.env.local in development, real env vars in CI).
loadEnvConfig(process.cwd());

// Always a local production build: the tests write straight into DATABASE_URL,
// and never run against a deployment (CLAUDE.md § Tests de bout en bout).
const baseURL = "http://localhost:3000";

// The width sweep's tests (e2e/telephone.spec.ts), by the title of their group.
const SWEEP = /à toutes les largeurs, de 320 à 1600 px, aucune page ne déborde/;

// e2e/fake-discord.mjs
const FAKE_DISCORD = "http://localhost:3999";

// e2e/fake-storage.mjs
const FAKE_STORAGE = "http://localhost:3998";

export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/global-setup.ts",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  // A test that only passes on a retry fails the check, named in the log (CLAUDE.md § Qui merge).
  failOnFlakyTests: !!process.env.CI,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL,
    trace: "on-first-retry",
    // The CI's fonts in every session too (e2e/fonts.conf): a layout too tight for them fails here first.
    // Only on top of the system's fontconfig, which the file includes: without it, no font at all.
    launchOptions: existsSync("/etc/fonts/fonts.conf")
      ? { env: { ...process.env, FONTCONFIG_FILE: path.resolve("e2e/fonts.conf") } }
      : {},
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] }, testIgnore: /\.apres\.spec\.ts$/, grepInvert: SWEEP },
    // The sweep of every page at every width, a project of its own so that the CI
    // spreads its widths over its machines: sharded with the rest, they would all land on one.
    { name: "largeurs", use: { ...devices["Desktop Chrome"] }, testMatch: /telephone\.spec\.ts$/, grep: SWEEP },
    // Tests that change what every page of the shop shows (a shop-wide setting)
    // run once the others are done, so they never see it half-changed.
    {
      name: "apres",
      use: { ...devices["Desktop Chrome"] },
      testMatch: /\.apres\.spec\.ts$/,
      dependencies: ["chromium", "largeurs"],
    },
  ],
  webServer: [
    // A fake Discord, for signing in with Discord (e2e/discord.spec.ts).
    {
      command: "node e2e/fake-discord.mjs",
      url: `${FAKE_DISCORD}/health`,
      reuseExistingServer: !process.env.CI,
    },
    // A fake Supabase Storage, for the bards' songs (e2e/bardes.spec.ts).
    {
      command: "node e2e/fake-storage.mjs",
      url: `${FAKE_STORAGE}/health`,
      reuseExistingServer: !process.env.CI,
    },
    {
      command: "npm run start",
      url: baseURL,
      reuseExistingServer: !process.env.CI,
      env: {
        DISCORD_CLIENT_ID: "comptoir-e2e",
        DISCORD_CLIENT_SECRET: "comptoir-e2e-secret",
        DISCORD_AUTHORIZE_URL: `${FAKE_DISCORD}/oauth2/authorize`,
        DISCORD_API_URL: `${FAKE_DISCORD}/api`,
        SUPABASE_URL: FAKE_STORAGE,
        SUPABASE_SERVICE_ROLE_KEY: "fake-service-key",
        // Preview sign-in links (e2e/connexion-preview.spec.ts).
        PREVIEW_LOGIN_PUBLIC_KEY: TEST_PREVIEW_PUBLIC_KEY,
      },
    },
  ],
});
