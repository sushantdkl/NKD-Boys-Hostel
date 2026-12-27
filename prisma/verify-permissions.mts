import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../lib/generated/prisma/client.js";

/* ==========================================================================
   PERMISSION VERIFICATION

   Checks the RBAC catalogue against what each seeded role can actually reach,
   and proves the server-side guard refuses a caller who lacks a permission -
   independently of whether the UI would have shown them the button.

   Run with: npm run db:verify-permissions
   ========================================================================== */

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });

let passed = 0;
let failed = 0;

function check(label: string, condition: boolean, detail = "") {
  if (condition) {
    console.log(`  ok    ${label}`);
    passed += 1;
  } else {
    console.log(`  FAIL  ${label}${detail ? `\n        ${detail}` : ""}`);
    failed += 1;
  }
}

async function main() {
  console.log("Verifying role-based access control.\n");

  const { navSections } = await import("../lib/nav.js");
  const { PERMISSION_CODES, SYSTEM_ROLES } = await import("../lib/server/permissions.js");
  const { sessionHas } = await import("../lib/server/auth.js");

  console.log("CATALOGUE");
  const dbPermissions = await db.permission.findMany({ select: { code: true } });
  const dbCodes = new Set(dbPermissions.map((p) => p.code));
  const missing = PERMISSION_CODES.filter((c) => !dbCodes.has(c));
  check("every catalogue permission is seeded", missing.length === 0, missing.join(", "));

  const orphans = [...dbCodes].filter((c) => !PERMISSION_CODES.includes(c));
  check("no orphan permissions linger in the database", orphans.length === 0, orphans.join(", "));

  /* Every nav module must name a permission that actually exists, or the
     sidebar would hide it from everyone including a super admin. */
  const badGates = navSections.filter((s) => !s.permission || !dbCodes.has(s.permission));
  check(
    "every nav module gates on a real permission",
    badGates.length === 0,
    badGates.map((s) => `${s.href}: ${s.permission ?? "none"}`).join(", ")
  );

  console.log("\nROLES");
  for (const role of SYSTEM_ROLES) {
    const row = await db.role.findFirstOrThrow({
      where: { code: role.code },
      include: { permissions: { include: { permission: true } } },
    });
    const granted = new Set(row.permissions.map((rp) => rp.permission.code));
    check(
      `${role.name} has exactly its declared grants (${role.permissions.length})`,
      granted.size === role.permissions.length && role.permissions.every((c) => granted.has(c)),
      `declared ${role.permissions.length}, stored ${granted.size}`
    );
  }

  console.log("\nGUARD BEHAVIOUR");
  const makeSession = (permissions: string[], isSuperAdmin = false) => ({
    isSuperAdmin,
    permissions: new Set(permissions),
  });

  check(
    "a super admin passes a permission it was never granted",
    sessionHas(makeSession([], true), "billing.invoice.void")
  );
  check(
    "a normal role passes only what it holds",
    sessionHas(makeSession(["rooms.room.view"]), "rooms.room.view") &&
      !sessionHas(makeSession(["rooms.room.view"]), "rooms.room.update")
  );
  check("no session passes anything", !sessionHas(null, "rooms.room.view"));

  console.log("\nSEPARATION OF DUTIES");
  const byCode = Object.fromEntries(SYSTEM_ROLES.map((r) => [r.code, new Set(r.permissions)]));

  check(
    "only a super admin can change roles and permissions",
    !["WARDEN", "ACCOUNTANT", "RECEPTIONIST", "HOUSEKEEPING", "MESS_MANAGER"].some((code) =>
      byCode[code].has("users.role.manage")
    )
  );
  check(
    "a receptionist cannot check out a resident who still owes money",
    !byCode.RECEPTIONIST.has("residents.resident.checkout_with_dues")
  );
  check("a receptionist cannot reverse a payment", !byCode.RECEPTIONIST.has("billing.payment.reverse"));
  check("a warden cannot void an issued invoice", !byCode.WARDEN.has("billing.invoice.void"));
  check("a warden cannot approve a refund", !byCode.WARDEN.has("billing.refund.approve"));
  check("a mess manager cannot see resident billing", !byCode.MESS_MANAGER.has("billing.invoice.view"));
  check("an accountant cannot admit a resident", !byCode.ACCOUNTANT.has("residents.resident.create"));
  check("housekeeping cannot see the ledger", !byCode.HOUSEKEEPING.has("accounts.ledger.view"));

  console.log("\nMODULE VISIBILITY BY ROLE");
  for (const role of SYSTEM_ROLES) {
    const granted = byCode[role.code];
    const visible = navSections.filter((s) => role.code === "SUPER_ADMIN" || granted.has(s.permission));
    console.log(`   ${role.name.padEnd(24)} sees ${String(visible.length).padStart(2)}/${navSections.length} modules`);
  }

  /* A role that can see no modules at all would sign in to an empty console. */
  for (const role of SYSTEM_ROLES) {
    const granted = byCode[role.code];
    const visible = navSections.filter((s) => role.code === "SUPER_ADMIN" || granted.has(s.permission));
    check(`${role.name} can reach at least one module`, visible.length > 0);
  }

  console.log(`\n${passed} passed, ${failed} failed.`);
  if (failed > 0) process.exitCode = 1;
}

main()
  .catch((error) => {
    console.error("\nVerification crashed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });
