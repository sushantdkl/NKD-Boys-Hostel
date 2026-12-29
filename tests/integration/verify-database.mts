import "./guard.mjs";
import assert from "node:assert/strict";
import { db } from "../../src/server/db/index.js";
import { tables } from "../../src/server/db/tables.js";

try {
  // Catch drift between the SQL baseline and the field / relationship catalogue.
  for (const [name, table] of Object.entries(tables)) {
    const model = name[0].toLowerCase() + name.slice(1);
    const include = Object.fromEntries(Object.keys(table.links).map(key => [key, true]));
    await db[model].findFirst({ include });
  }

  const admin = await db.user.findFirstOrThrow({
    include: { role: { include: { permissions: { include: { permission: true } } } } },
  });
  assert.ok(admin.role.permissions[0].permission.code);
  assert.ok(admin.createdAt instanceof Date);
  assert.equal(await db.user.count({ where: { email: { contains: "%" } } }), 0);
  await assert.rejects(db.transaction(async tx => {
    await tx.user.update({ where: { id: admin.id }, data: { email: "rollback@example.test" } });
    throw new Error("rollback probe");
  }), /rollback probe/);
  assert.equal((await db.user.findUniqueOrThrow({ where: { id: admin.id } })).email, admin.email);
  console.log("Verified database relationships, permission loading, filters and rollback.");
} finally {
  await db.close();
}
