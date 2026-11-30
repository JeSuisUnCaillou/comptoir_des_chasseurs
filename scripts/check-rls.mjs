// Fails when a table of the public schema doesn't enable row-level security.
// Supabase serves that schema through its public Data API: a table without it
// can be read and changed by anyone holding the project's anon key. Run by CI
// after the migrations; see the note at the top of lib/db/schema.ts.
import nextEnv from "@next/env";
import postgres from "postgres";
import { connectionOptions, migrationUrl } from "../lib/db/url.mjs";

nextEnv.loadEnvConfig(process.cwd());
const { url, ssl } = connectionOptions(migrationUrl());
const client = postgres(url, { ssl, max: 1, prepare: false, onnotice: () => {} });
try {
  const open = await client`
    select tablename from pg_tables
    where schemaname = 'public' and not rowsecurity
    order by tablename`;
  if (open.length > 0) {
    console.error(
      `Tables sans row-level security, exposées par l'API publique de Supabase : ${open
        .map((t) => t.tablename)
        .join(", ")}. Ajoute .enableRLS() à leur pgTable dans lib/db/schema.ts.`,
    );
    process.exitCode = 1;
  } else {
    console.log("Toutes les tables du schéma public ont la row-level security.");
  }
} finally {
  await client.end();
}
