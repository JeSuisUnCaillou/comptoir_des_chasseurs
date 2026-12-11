// Where the bards' songs are stored: Supabase Storage, through its HTTP API
// and the project's service key (never sent to the browser). Vercel's
// Supabase integration provides SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY;
// previews use the preview project's, prefixed with PREVIEW_ like its
// database (lib/db/url.mjs), and never production's. The e2e tests point
// them at a fake (e2e/fake-storage.mjs).

/** The bucket that holds the songs, public: anyone may listen. */
export const SONGS_BUCKET = "bardes";

/** The Storage API to talk to, or null when none is configured (no sending then). */
export function storageConfig(env = process.env) {
  const preview = env.VERCEL_ENV === "preview";
  const url = preview ? env.PREVIEW_SUPABASE_URL : env.SUPABASE_URL;
  const key = preview ? env.PREVIEW_SUPABASE_SERVICE_ROLE_KEY : env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return { api: `${url.replace(/\/+$/, "")}/storage/v1`, key };
}
