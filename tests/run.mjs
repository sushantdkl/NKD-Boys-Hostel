import "dotenv/config";
import { randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
import { readdir } from "node:fs/promises";
import pg from "pg";
import { checkUpgrade } from "./upgrade.mjs";

// Each suite gets a fresh copy of the seeded database.
const url = new URL(process.env.TEST_DATABASE_URL ?? "postgresql://localhost/postgres");
for (const key of url.searchParams.keys()) {
  if (key !== "host" || url.searchParams.getAll(key).length > 1) throw new Error("Unexpected test URL parameter");
}
const host = url.searchParams.get("host") ?? url.hostname;
if (!["localhost", "127.0.0.1", "[::1]"].includes(host) && !host.startsWith("/")) {
  throw new Error("TEST_DATABASE_URL must point to local PostgreSQL");
}
const admin = new pg.Client({ connectionString: url.href });
const template = "nkd_test_" + randomBytes(8).toString("hex");
const env = {
  ...process.env, HMS_NUMBER_SCOPE: "2026-27", SEED_ADMIN_EMAIL: "operator@example.test", HMS_ORGANIZATION_ID: "", HMS_HOSTEL_CODE: "", SEED_ADMIN_PASSWORD: randomBytes(24).toString("hex"),
  SESSION_SECRET: randomBytes(32).toString("hex"), TSX_TSCONFIG_PATH: "tsconfig.json",
};

function run(database, file, ...flags) {
  url.pathname = "/" + database;
  const { status, error } = spawnSync(process.execPath, ["--conditions=react-server", "--import", "tsx", file, ...flags], {
    stdio: "inherit", env: { ...env, DATABASE_URL: url.href },
  });
  if (error) throw error;
  return status === 0;
}

await admin.connect();
try {
  await admin.query("CREATE DATABASE " + template);
  try {
    if (!run(template, "database/migrate.mjs", "--new") || !run(template, "database/seed.mts")) {
      throw new Error("Failed to prepare the test database");
    }
    const only = process.argv[2];
    if (!only || only === "upgrade") {
      const upgrade = template + "_upgrade";
      await admin.query("CREATE DATABASE " + upgrade);
      try {
        url.pathname = "/" + upgrade;
        await checkUpgrade(url.href);
      } finally {
        await admin.query("DROP DATABASE " + upgrade);
      }
    }
    for (const file of await readdir("tests/integration")) {
      if (!file.endsWith(".mts") || (only && !file.includes(only))) continue;
      const name = template + "_suite";
      await admin.query(`CREATE DATABASE ${name} TEMPLATE ${template}`);
      try {
        console.log(file);
        if (!run(name, "tests/integration/" + file)) process.exitCode = 1;
      } finally {
        await admin.query("DROP DATABASE " + name);
      }
    }
  } finally {
    await admin.query("DROP DATABASE " + template);
  }
} finally {
  await admin.end();
}
