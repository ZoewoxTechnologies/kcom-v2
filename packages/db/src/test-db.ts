import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { fileURLToPath } from "node:url";
import * as schema from "./schema.js";

/**
 * A dump of a fully migrated database, built once per test file (module instance) and cloned
 * for every createTestDb call. Running every migration for each test is what made the suite slow
 * and flaky.
 */
let template: Promise<Blob> | undefined;

async function buildTemplate(): Promise<Blob> {
  const client = new PGlite();
  await migrate(drizzle(client, { schema }), {
    migrationsFolder: fileURLToPath(new URL("../migrations", import.meta.url)),
  });
  const dump = await client.dumpDataDir("none");
  await client.close();
  return dump;
}

/** In-memory Postgres with all migrations applied. For tests only. */
export async function createTestDb() {
  template ??= buildTemplate();
  const loadDataDir = await template;
  const client = new PGlite({ loadDataDir });
  return drizzle(client, { schema });
}
