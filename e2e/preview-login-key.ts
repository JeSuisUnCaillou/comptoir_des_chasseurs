import { createHash, createPrivateKey, createPublicKey } from "node:crypto";

// A fixed key pair for the preview sign-in links in the tests, derived from a
// seed so nothing that looks like a private key sits in the repository. The
// app takes its public half from PREVIEW_LOGIN_PUBLIC_KEY (playwright.config.ts);
// the previews only trust the key written in lib/auth/preview-login-token.ts.
const seed = createHash("sha256").update("comptoir-e2e-preview-login").digest();
const PKCS8_ED25519 = Buffer.from("302e020100300506032b657004220420", "hex");
const privateKey = createPrivateKey({ key: Buffer.concat([PKCS8_ED25519, seed]), format: "der", type: "pkcs8" });

export const TEST_PREVIEW_PRIVATE_KEY = privateKey.export({ format: "pem", type: "pkcs8" }).toString();
export const TEST_PREVIEW_PUBLIC_KEY = createPublicKey(privateKey).export({ format: "pem", type: "spki" }).toString();
