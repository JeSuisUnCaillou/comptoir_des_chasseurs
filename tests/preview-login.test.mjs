// Where preview sign-in links work (lib/auth/preview-login-token.ts): never
// in production, whatever else the environment holds.
import assert from "node:assert/strict";
import { test } from "node:test";
import { PREVIEW_PUBLIC_KEY, previewLoginKey } from "../lib/auth/preview-login-token.ts";

const TEST_KEY = "clé de test";

test("jamais en production, même avec une clé dans l'environnement", () => {
  assert.equal(previewLoginKey({ VERCEL: "1", VERCEL_ENV: "production" }), null);
  assert.equal(previewLoginKey({ VERCEL: "1", VERCEL_ENV: "production", PREVIEW_LOGIN_PUBLIC_KEY: TEST_KEY }), null);
  assert.equal(previewLoginKey({ VERCEL_ENV: "production", PREVIEW_LOGIN_PUBLIC_KEY: TEST_KEY }), null);
});

test("sur une preview Vercel, seulement la clé du dépôt", () => {
  assert.equal(previewLoginKey({ VERCEL: "1", VERCEL_ENV: "preview" }), PREVIEW_PUBLIC_KEY);
  assert.equal(previewLoginKey({ VERCEL: "1", VERCEL_ENV: "preview", PREVIEW_LOGIN_PUBLIC_KEY: TEST_KEY }), PREVIEW_PUBLIC_KEY);
});

test("ailleurs sur Vercel, rien", () => {
  assert.equal(previewLoginKey({ VERCEL: "1", VERCEL_ENV: "development", PREVIEW_LOGIN_PUBLIC_KEY: TEST_KEY }), null);
  assert.equal(previewLoginKey({ VERCEL: "1" }), null);
});

test("hors de Vercel (tests, poste local), la clé donnée par l'environnement, sinon rien", () => {
  assert.equal(previewLoginKey({ PREVIEW_LOGIN_PUBLIC_KEY: TEST_KEY }), TEST_KEY);
  assert.equal(previewLoginKey({}), null);
});
