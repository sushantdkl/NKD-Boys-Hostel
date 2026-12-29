import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import pg from "pg";
import { migrate } from "../database/migrate.mjs";

/* FR-API-008 / NFR-OPS-007: upgrade a populated pre-runner database. */
const legacy = `
  CREATE TABLE _prisma_migrations (id varchar(36) PRIMARY KEY, checksum varchar(64) NOT NULL,
    finished_at timestamptz, migration_name varchar(255) NOT NULL, logs text, rolled_back_at timestamptz,
    started_at timestamptz NOT NULL DEFAULT now(), applied_steps_count integer NOT NULL DEFAULT 0);
  INSERT INTO _prisma_migrations (id, checksum, finished_at, migration_name) VALUES ('1', 'x', now(), '20260825085440_init_hms');
  INSERT INTO "Organization" (id, name, "updatedAt") VALUES ('org', 'Upgrade', now());
  INSERT INTO "Hostel" (id, "organizationId", name, code, "updatedAt") VALUES ('h', 'org', 'Upgrade', 'UP', now());
  INSERT INTO "Setting" (id, "organizationId", key, value, "updatedAt") VALUES ('s', 'org', 'probe', 'kept', now());
  INSERT INTO "Resident" (id, code, "fullName", phone, "updatedAt") VALUES ('r', 'R-1', 'Upgrade', '+9779800000000', now());
  INSERT INTO "FileAttachment" (id, "storageKey", "originalName", "mimeType", "sizeBytes", kind) VALUES ('f', 'probe', 'id.pdf', 'application/pdf', 1, 'IDENTIFICATION');
  INSERT INTO "ResidentDocument" (id, "residentId", "fileId", kind, "identificationType", "identificationNumber", "updatedAt")
    VALUES ('d', 'r', 'f', 'IDENTIFICATION', 'CITIZENSHIP', ' 12-34/५६ ', now());`;

async function attempt(client) {
  await client.query("BEGIN");
  try {
    await migrate(client);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
}

export async function checkUpgrade(connectionString) {
  const client = new pg.Client({ connectionString });
  await client.connect();
  const one = async sql => (await client.query(sql)).rows[0];
  const exists = async name => (await client.query("SELECT to_regclass($1) IS NOT NULL AS found", [name])).rows[0].found;
  try {
    await client.query(await readFile(new URL("../database/schema.sql", import.meta.url), "utf8"));
    await client.query(legacy);

    // A failure in the last migration must undo every earlier one.
    await client.query("UPDATE _prisma_migrations SET finished_at = NULL");
    await assert.rejects(attempt(client), /legacy migration history/);
    assert.ok(!(await exists("hms_schema_version")) && !(await exists("hms_rate_limit")));
    await client.query("UPDATE _prisma_migrations SET finished_at = now()");

    await attempt(client);
    await attempt(client);
    assert.ok(!(await exists("_prisma_migrations")));
    assert.equal((await one(`SELECT value FROM "Setting" WHERE id = 's'`)).value, "kept");
    assert.equal((await one(`SELECT new_value FROM hms_setting_version WHERE setting_id = 's'`)).new_value, "kept");
    assert.equal((await one(`SELECT code FROM "Hostel" WHERE id = 'h'`)).code, "UP");
    assert.deepEqual(await one("SELECT resident_id, reference, reference_key FROM hms_resident_identity"),
      { resident_id: "r", reference: "12-34/५६", reference_key: "123456" });

    await client.query("UPDATE hms_schema_version SET checksum = 'tampered' WHERE filename = '010-platform.sql'");
    await assert.rejects(attempt(client), /history mismatch/);
    console.log("FR-API-008/NFR-OPS-007 upgrade, rollback, rerun and checksum checks passed.");
  } finally {
    await client.end();
  }
}
