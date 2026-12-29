import "dotenv/config";

import { db } from "../src/server/db/index.js";
import { hash as argonHash } from "@node-rs/argon2";
import { PERMISSIONS, SYSTEM_ROLES, SUPER_ADMIN_CODE } from "../src/server/permissions.js";

if (!process.env.SEED_ADMIN_EMAIL || !process.env.SEED_ADMIN_PASSWORD) throw new Error("Set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD in .env");

/* ==========================================================================
   SEED

   Establishes the property spine and the security model for a fresh database:
   organisation, hostel, floors, room types, rooms, beds, permissions, roles,
   the first super-admin, settings and number sequences.

   Reference setup runs in one transaction on a new local database.
   ========================================================================== */


const ARGON_OPTIONS = { memoryCost: 19456, timeCost: 2, parallelism: 1 };

// --------------------------------------------------------------------------
import { ROOM_TYPES, FLOORS, ROOM_PLAN, OUT_OF_SERVICE_ROOMS, MAINTENANCE_BEDS, BED_LETTERS, MEAL_PLANS, ASSET_CATEGORIES, STOCK_ITEMS, LAUNDRY_PRICES, NUMBER_SEQUENCES, SETTINGS, organizationProfile, hostelProfile } from "./seed-data.mts";
import { fiscalYearScope } from "../src/server/numbering.js";
import { issueTemporaryGrant } from "../src/server/platform/temporary.js";

async function main(db) {
  if (process.env.NODE_ENV === "production") throw new Error("Reference configuration is for development only");
  const tenantId = process.env.HMS_ORGANIZATION_ID || crypto.randomUUID();
  const existing = await db.organization.findFirst();
  if (existing) throw new Error("Reference seed requires an empty database. Use db:migrate for an existing site.");
  const organization = await db.organization.create({ data: { ...organizationProfile, id: tenantId } });
  const hostel = await db.hostel.create({ data: { ...hostelProfile, organizationId: organization.id,
    code: process.env.HMS_HOSTEL_CODE || hostelProfile.code } });
  console.log("Created organization", organization.id, "and hostel", hostel.code);

  // --- Floors ------------------------------------------------------------
  const floorByLevel = new Map<number, string>();
  for (const floor of FLOORS) {
    const row = await db.floor.upsert({
      where: { hostelId_level: { hostelId: hostel.id, level: floor.level } },
      update: { name: floor.name },
      create: { hostelId: hostel.id, level: floor.level, name: floor.name },
    });
    floorByLevel.set(floor.level, row.id);
  }
  console.log(`  floors         ${floorByLevel.size}`);

  // --- Room types --------------------------------------------------------
  const roomTypeByCode = new Map<string, { id: string; rent: string }>();
  for (const type of ROOM_TYPES) {
    const row = await db.roomType.upsert({
      where: { hostelId_code: { hostelId: hostel.id, code: type.code } },
      update: {
        name: type.name,
        defaultCapacity: type.capacity,
        baseMonthlyRent: type.rent,
        baseNightlyRate: type.nightly,
        securityDeposit: type.deposit,
        amenities: type.amenities,
        description: type.description,
      },
      create: {
        hostelId: hostel.id,
        code: type.code,
        name: type.name,
        defaultCapacity: type.capacity,
        baseMonthlyRent: type.rent,
        baseNightlyRate: type.nightly,
        securityDeposit: type.deposit,
        amenities: type.amenities,
        description: type.description,
      },
    });
    roomTypeByCode.set(type.code, { id: row.id, rent: type.rent });
  }
  console.log(`  room types     ${roomTypeByCode.size}`);

  // --- Rooms and beds ----------------------------------------------------
  let bedCount = 0;
  for (const [number, level, typeCode] of ROOM_PLAN) {
    const type = ROOM_TYPES.find((t) => t.code === typeCode)!;
    const typeRow = roomTypeByCode.get(typeCode)!;
    const outOfService = OUT_OF_SERVICE_ROOMS.has(number);

    const room = await db.room.upsert({
      where: { hostelId_number: { hostelId: hostel.id, number } },
      update: {
        floorId: floorByLevel.get(level)!,
        roomTypeId: typeRow.id,
        capacity: type.capacity,
        status: outOfService ? "OUT_OF_SERVICE" : "ACTIVE",
      },
      create: {
        hostelId: hostel.id,
        floorId: floorByLevel.get(level)!,
        roomTypeId: typeRow.id,
        number,
        capacity: type.capacity,
        genderAllowance: "MALE",
        status: outOfService ? "OUT_OF_SERVICE" : "ACTIVE",
        notes: outOfService ? "Floor re-tiling - offline until further notice." : null,
      },
    });

    for (let i = 0; i < type.capacity; i += 1) {
      const label = BED_LETTERS[i];
      const key = `${number}-${label}`;
      const status = outOfService
        ? "OUT_OF_SERVICE"
        : MAINTENANCE_BEDS.has(key)
          ? "MAINTENANCE_REQUIRED"
          : "AVAILABLE";

      await db.bed.upsert({
        where: { roomId_label: { roomId: room.id, label } },
        update: { status },
        create: { roomId: room.id, label, status },
      });
      bedCount += 1;
    }
  }
  console.log(`  rooms          ${ROOM_PLAN.length}`);
  console.log(`  beds           ${bedCount}`);

  // --- Permissions -------------------------------------------------------
  for (const permission of PERMISSIONS) {
    await db.permission.upsert({
      where: { code: permission.code },
      update: { module: permission.module, action: permission.action, description: permission.description },
      create: permission,
    });
  }
  const permissionByCode = new Map(
    (await db.permission.findMany({ select: { id: true, code: true } })).map((p) => [p.code, p.id])
  );
  console.log(`  permissions    ${permissionByCode.size}`);

  // --- Roles -------------------------------------------------------------
  const roleByCode = new Map<string, string>();
  for (const role of SYSTEM_ROLES) {
    const row = await db.role.upsert({
      where: { organizationId_code: { organizationId: organization.id, code: role.code } },
      update: { name: role.name, description: role.description, isSystem: true },
      create: {
        organizationId: organization.id,
        code: role.code,
        name: role.name,
        description: role.description,
        isSystem: true,
      },
    });
    roleByCode.set(role.code, row.id);

    /* Re-grant declaratively: the catalogue is the source of truth, so a role's
       grants converge on it rather than accumulating drift. */
    await db.rolePermission.deleteMany({ where: { roleId: row.id } });
    await db.rolePermission.createMany({
      data: role.permissions
        .map((code) => permissionByCode.get(code))
        .filter((id): id is string => Boolean(id))
        .map((permissionId) => ({ roleId: row.id, permissionId })),
      skipDuplicates: true,
    });
  }
  console.log(`  roles          ${roleByCode.size}`);

  // --- First super admin -------------------------------------------------
  const adminEmail = process.env.SEED_ADMIN_EMAIL.toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD;
  const passwordHash = await argonHash(adminPassword, ARGON_OPTIONS);

  const admin = await db.user.upsert({
    where: { email: adminEmail },
    update: { roleId: roleByCode.get(SUPER_ADMIN_CODE)!, status: "ACTIVE" },
    create: {
      organizationId: organization.id,
      email: adminEmail,
      fullName: process.env.SEED_ADMIN_NAME || "Super Admin",
      passwordHash,
      status: "ACTIVE",
      roleId: roleByCode.get(SUPER_ADMIN_CODE)!,
      /* Forces a change on first sign-in, so the seeded password cannot become
         the long-lived production credential. */
      mustChangePassword: true,
      passwordChangedAt: new Date(),
    },
  });
  console.log(`  super admin    ${admin.email}`);

  // --- Meal plans --------------------------------------------------------
  for (const plan of MEAL_PLANS) {
    await db.mealPlan.upsert({
      where: { organizationId_code: { organizationId: organization.id, code: plan.code } },
      update: { name: plan.name, monthlyCharge: plan.charge, perMealCharge: plan.perMeal },
      create: {
        organizationId: organization.id,
        code: plan.code,
        name: plan.name,
        includesBreakfast: plan.b,
        includesLunch: plan.l,
        includesSnacks: plan.s,
        includesDinner: plan.d,
        monthlyCharge: plan.charge,
        perMealCharge: plan.perMeal,
        description: plan.description,
      },
    });
  }
  console.log(`  meal plans     ${MEAL_PLANS.length}`);

  // --- Asset categories --------------------------------------------------
  for (const category of ASSET_CATEGORIES) {
    await db.assetCategory.upsert({
      where: { organizationId_code: { organizationId: organization.id, code: category.code } },
      update: { name: category.name, usefulLifeMonths: category.life },
      create: {
        organizationId: organization.id,
        code: category.code,
        name: category.name,
        usefulLifeMonths: category.life,
      },
    });
  }
  console.log(`  asset cats     ${ASSET_CATEGORIES.length}`);

  // --- Stock items -------------------------------------------------------
  for (const item of STOCK_ITEMS) {
    await db.stockItem.upsert({
      where: { organizationId_code: { organizationId: organization.id, code: item.code } },
      update: { name: item.name, reorderLevel: item.reorder },
      create: {
        organizationId: organization.id,
        code: item.code,
        name: item.name,
        category: item.category,
        unit: item.unit,
        isKitchenItem: item.kitchen,
        reorderLevel: item.reorder,
      },
    });
  }
  console.log(`  stock items    ${STOCK_ITEMS.length}`);

  // --- Laundry price list ------------------------------------------------
  for (const item of LAUNDRY_PRICES) {
    await db.laundryItemPrice.upsert({
      where: { code: item.code },
      update: { name: item.name, unitPrice: item.price, turnaroundHours: item.hours },
      create: { code: item.code, name: item.name, unitPrice: item.price, turnaroundHours: item.hours },
    });
  }
  console.log(`  laundry prices ${LAUNDRY_PRICES.length}`);

  // --- Number sequences --------------------------------------------------
  const scope = fiscalYearScope();
  for (const sequence of NUMBER_SEQUENCES) {
    await db.numberSequence.upsert({
      where: {
        organizationId_key_scope: { organizationId: organization.id, key: sequence.key, scope },
      },
      update: {},
      create: {
        organizationId: organization.id,
        key: sequence.key,
        scope,
        prefix: sequence.prefix,
        padding: 4,
        nextValue: 1,
      },
    });
  }
  console.log(`  sequences      ${NUMBER_SEQUENCES.length} (scope ${scope})`);

  // --- Settings ----------------------------------------------------------
  for (const setting of SETTINGS) {
    await db.setting.upsert({
      where: { organizationId_key: { organizationId: organization.id, key: setting.key } },
      update: { label: setting.label, category: setting.category },
      create: {
        organizationId: organization.id,
        key: setting.key,
        value: setting.value,
        valueType: setting.type as never,
        category: setting.category,
        label: setting.label,
      },
    });
  }
  console.log(`  settings       ${SETTINGS.length}`);

  const account = await db.user.findUniqueOrThrow({ where: { email: adminEmail } });
  await issueTemporaryGrant(db, account.id, account.passwordHash);
  console.log("\nSeed complete.");
  console.log(`Sign in at /admin/login as ${adminEmail}`);
  console.log("You will be asked to set a new password on first sign-in.\n");
}

db.transaction(main)
  .catch((error) => {
    console.error("\nSeed failed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await db.close();
  });
