import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, rename, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import * as schema from "./schema.js";

const migrationsFolder = fileURLToPath(new URL("../migrations", import.meta.url));

/**
 * A dump of a fully migrated database. Running every migration for each test is what made the
 * suite slow and flaky, so it is built once and cloned for every createTestDb call. It is also
 * cached on disk, keyed by the migration contents, so parallel test files (and later runs) reuse
 * it instead of each migrating their own copy.
 */
let template: Promise<Blob> | undefined;

async function migrationsKey(): Promise<string> {
  const hash = createHash("sha1");
  for (const file of (await readdir(migrationsFolder, { recursive: true })).sort()) {
    if (!/\.(sql|json)$/.test(file)) continue;
    hash.update(file).update(await readFile(join(migrationsFolder, file)));
  }
  return hash.digest("hex").slice(0, 16);
}

async function buildTemplate(): Promise<Blob> {
  const dir = join(tmpdir(), "kcom-test-db");
  const cached = join(dir, `${await migrationsKey()}.tgz`);
  try {
    return new Blob([await readFile(cached)]);
  } catch {
    // Not built yet.
  }
  const client = new PGlite();
  await migrate(drizzle(client, { schema }), { migrationsFolder });
  const dump = await client.dumpDataDir("none");
  await client.close();
  try {
    // Write then rename, so a parallel reader never sees a half-written file.
    await mkdir(dir, { recursive: true });
    const tmp = `${cached}.${process.pid}.${Date.now()}`;
    await writeFile(tmp, Buffer.from(await dump.arrayBuffer()));
    await rename(tmp, cached);
  } catch {
    // The cache is an optimization only.
  }
  return dump;
}

/** In-memory Postgres with all migrations applied. For tests only. */
export async function createTestDb() {
  template ??= buildTemplate();
  const client = new PGlite({ loadDataDir: await template });
  return drizzle(client, { schema });
}
