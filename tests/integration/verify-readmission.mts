import "./guard.mjs";
import assert from "node:assert/strict";
import { admitResident } from "../../src/server/residents/admission.js";
import { checkoutResident } from "../../src/server/residents/checkout.js";
import { findMatches } from "../../src/server/residents/identity.js";
import { admissionSchema, matchSchema } from "../../src/lib/validation/residents.js";
import { getAssignableBeds } from "../../src/server/rooms/queries.js";
import { db } from "../../src/server/db/index.js";

/* FR-RES-007 / FR-RES-008. Duplicate review and readmission. */
try {
  const admin = await db.user.findFirstOrThrow({ include: { role: true } });
  const hostel = await db.hostel.findFirstOrThrow();
  const session = { user: { id: admin.id, organizationId: admin.organizationId, hostelId: hostel.id, role: admin.role },
    isSuperAdmin: true, permissions: new Set<string>() } as never;
  const beds = (await getAssignableBeds({ hostelId: hostel.id })).map(bed => bed.id);
  assert.ok(beds.length >= 6);

  type Options = { name?: string; phone?: string; id?: string; bed: string; date?: string; guardian?: string;
    resolution?: object; district?: string };
  const build = ({ name = "Test Returning", phone = "9841111111", id = "12-34-56-78901", bed, date = "2026-08-01",
    guardian = "9841999999", resolution, district }: Options) => admissionSchema.parse({
    resolution, personal: { fullName: name, phone },
    addresses: { permanent: { district }, current: {}, currentSameAsPermanent: true },
    guardian: { fullName: "Test Guardian " + guardian.slice(-1), relation: "Parent", phone: guardian },
    identification: { identificationType: "CITIZENSHIP", identificationNumber: id },
    allocation: { hostelId: hostel.id, bedId: bed }, meals: {},
    stay: { admissionDate: date, monthlyRent: "9000" }, billing: { firstDueDate: date },
  });
  const admit = (options: Options) => admitResident(build(options), session);
  const counts = async () => (await db.sql`SELECT (SELECT count(*)::int FROM "Resident") AS residents,
    (SELECT count(*)::int FROM "Stay") AS stays, (SELECT count(*)::int FROM "Invoice") AS invoices,
    (SELECT count(*)::int FROM "BedAssignment") AS assignments, (SELECT count(*)::int FROM hms_duplicate_review) AS reviews`)[0];

  const first = await admit({ bed: beds[0], district: "Kaski" });
  assert.equal(first.readmitted, false);
  const [stored] = await db.sql`SELECT reference FROM hms_resident_identity WHERE resident_id = ${first.resident.id}`;
  assert.equal(stored.reference, "12-34-56-78901", "the ID number is kept without a scan");

  // Formatting, Devanagari digits and shared phones are all flagged.
  const probe = (phone: string, id: string) => findMatches(db, matchSchema.parse({
    personal: { phone }, identification: { identificationType: "CITIZENSHIP", identificationNumber: id } }));
  assert.deepEqual((await probe("9842222222", "12 34 56/78901"))[0].reasons, ["IDENTITY"]);
  assert.deepEqual((await probe("9842222222", "१२-३४-५६-७८९०१"))[0].reasons, ["IDENTITY"]);
  assert.deepEqual((await probe("+977 984-1111111", "other-1"))[0].reasons, ["PHONE"]);
  assert.equal((await probe("9842222222", "other-1")).length, 0);

  // Unreviewed, unrelated or premature decisions write nothing.
  const before = await counts();
  const same = { residentId: first.resident.id };
  await assert.rejects(admit({ bed: beds[1] }), { code: "DUPLICATE_REVIEW" });
  await assert.rejects(admit({ bed: beds[1], resolution: { distinct: { residentIds: ["someone-else"], reason: "Checked cards" } } }), { code: "DUPLICATE_REVIEW" });
  await assert.rejects(admit({ bed: beds[1], resolution: same }), /already has an open stay/);
  await assert.rejects(admit({ bed: beds[1], phone: "9843333333", id: "unrelated-9", resolution: same }), { code: "NOT_FOUND" });
  assert.deepEqual(await counts(), before);

  // A sibling on the same phone is admitted separately, with the reason kept.
  const sibling = await admit({ bed: beds[1], name: "Test Sibling", id: "99-88-77", resolution: {
    distinct: { residentIds: [first.resident.id], reason: "Brothers sharing one phone" } } });
  assert.notEqual(sibling.resident.id, first.resident.id);
  const [review] = await db.sql`SELECT * FROM hms_duplicate_review`;
  assert.deepEqual([review.resident_id, review.other_id, review.matched_on, review.actor_id],
    [sibling.resident.id, first.resident.id, ["PHONE"], admin.id]);
  await assert.rejects(db.sql`UPDATE hms_duplicate_review SET reason = 'changed later'`, /append-only/);
  await assert.rejects(db.sql`DELETE FROM hms_duplicate_review`, /append-only/);

  await checkoutResident({ stayId: first.stay.id, checkoutDate: new Date("2026-09-10"), remarks: "Course finished",
    outstandingHandling: "CONTINUE_WITH_DUE", bedStatusAfter: "AVAILABLE" } as never, session);
  await assert.rejects(admit({ bed: beds[2], date: "2026-09-01", resolution: same }), /before the previous checkout/);

  // Two desks readmit at once: one stay opens. The sibling pair is not asked about again.
  const race = await Promise.allSettled([beds[2], beds[3]].map(bed =>
    admit({ bed, name: "Typed Differently", date: "2026-10-01", guardian: "9841999998", resolution: same })));
  const won = race.filter(result => result.status === "fulfilled");
  assert.equal(won.length, 1);
  const again = won[0].value;
  assert.equal(again.readmitted, true);
  assert.deepEqual(again.resident, first.resident, "same ID, code and recorded name");

  const profile = await db.resident.findUniqueOrThrow({ where: { id: first.resident.id },
    include: { stays: true, invoices: true, guardians: true, addresses: true } });
  assert.equal(profile.status, "ACTIVE");
  assert.deepEqual(profile.stays.map((stay: { status: string }) => stay.status).sort(), ["ACTIVE", "COMPLETED"]);
  assert.equal(profile.invoices.length, 2);
  assert.equal(profile.guardians.length, 2);
  assert.deepEqual(profile.guardians.filter((g: { isPrimary: boolean }) => g.isPrimary).map((g: { phone: string }) => g.phone), ["+9779841999998"]);
  assert.equal(profile.addresses.length, 2);
  assert.ok(profile.addresses.every((a: { district: string }) => a.district === "Kaski"), "blank input keeps the stored address");
  const trail = await db.auditLog.findMany({ where: { entityId: first.resident.id } });
  assert.ok(trail.some((row: { summary: string }) => row.summary.includes("readmission")));
  assert.ok(!JSON.stringify(trail).includes("78901"), "audit holds no ID number");

  // Two desks register the same new person at once: one record.
  const twins = await Promise.allSettled([beds[4], beds[5]].map(bed =>
    admit({ bed, name: "Test Newcomer", phone: "9845555555", id: "55-55-55" })));
  assert.equal(twins.filter(result => result.status === "fulfilled").length, 1);
  const lost = twins.find(result => result.status === "rejected") as PromiseRejectedResult;
  assert.equal(lost.reason.code, "DUPLICATE_REVIEW");
  assert.equal(await db.resident.count({ where: { phone: "+9779845555555" } }), 1);

  // A blocked resident cannot be readmitted.
  await checkoutResident({ stayId: sibling.stay.id, checkoutDate: new Date("2026-09-10"), remarks: "Asked to leave",
    outstandingHandling: "CONTINUE_WITH_DUE", bedStatusAfter: "AVAILABLE" } as never, session);
  await db.resident.update({ where: { id: sibling.resident.id }, data: { status: "BLACKLISTED", blacklistedAt: new Date() } });
  await assert.rejects(admit({ bed: beds[1], id: "99-88-77", phone: "9846666666", date: "2026-10-01",
    resolution: { residentId: sibling.resident.id } }), /blocked from readmission/);

  console.log("FR-RES-007 verified matching, review, rollback, append-only decisions and concurrent admission.");
  console.log("FR-RES-008 verified readmission on the same profile with history kept, races, date order and blocked residents.");
} finally {
  await db.close();
}
