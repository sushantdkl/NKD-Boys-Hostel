import "dotenv/config";
import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import pg from "pg";

const directory = new URL("./migrations/", import.meta.url);

/** Applies pending files in order. Refuses edited, missing or reordered history. */
export async function migrate(client) {
  await client.query("SELECT pg_advisory_xact_lock(hashtext('aayatra.schema'))");
  await client.query(`CREATE TABLE IF NOT EXISTS hms_schema_version (
    filename text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now()
  )`);
  const applied = (await client.query("SELECT filename, checksum FROM hms_schema_version ORDER BY filename")).rows;
  const files = (await readdir(directory)).filter(name => /^\d{3}-[a-z-]+\.sql$/.test(name)).sort();
  if (applied.length > files.length) throw new Error("Database is ahead of this release");
  for (const [index, filename] of files.entries()) {
    const sql = await readFile(new URL(filename, directory), "utf8");
    const checksum = createHash("sha256").update(sql).digest("hex");
    if (applied[index]) {
      if (applied[index].filename !== filename || applied[index].checksum !== checksum) {
        throw new Error("Migration history mismatch at " + filename);
      }
      continue;
    }
    await client.query(sql);
    await client.query("INSERT INTO hms_schema_version(filename, checksum) VALUES ($1, $2)", [filename, checksum]);
    console.log("Applied", filename);
  }
}

// --new creates the tables in an empty database first. --dry-run saves nothing.
async function main(flags) {
  if (!process.env.DATABASE_URL) throw new Error("Set DATABASE_URL in .env first.");
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    await client.query("BEGIN");
    if (flags.includes("--new")) await client.query(await readFile(new URL("./schema.sql", import.meta.url), "utf8"));
    await migrate(client);
    const dryRun = flags.includes("--dry-run");
    await client.query(dryRun ? "ROLLBACK" : "COMMIT");
    console.log(dryRun ? "Rehearsal rolled back." : "Schema up to date.");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    await client.end();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) await main(process.argv.slice(2));
