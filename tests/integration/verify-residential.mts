import "./guard.mjs";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { admitResident } from "../../src/server/residents/admission.js";
import { admissionSchema } from "../../src/lib/validation/residents.js";
import { getAssignableBeds } from "../../src/server/rooms/queries.js";
import { db } from "../../src/server/db/index.js";
import { createInquiry, createPublicInquiry, changeInquiry, inquiryQueue } from "../../src/server/inquiries/service.js";

try {
  const admin = await db.user.findFirstOrThrow();
  const hostel = await db.hostel.findFirstOrThrow();
  const user = { id: admin.id, organizationId: admin.organizationId, hostelId: hostel.id };
  const session = { user, permissions: new Set(["residents.resident.view", "residents.resident.create"]) };
  const input = {
    requestId: randomUUID(), hostelId: hostel.id, source: "Reception", consent: true,
    fullName: "परीक्षण उदाहरण", phone: "9840001234", expectedStart: "2027-02-01",
  };
  assert.throws(() => createInquiry(input, { ...session, permissions: new Set() }), { code: "FORBIDDEN" });
  await assert.rejects(createInquiry({ ...input, hostelId: "wrong-hostel" }, session), { code: "FORBIDDEN" });
  assert.throws(() => createInquiry({ ...input, consent: false }, session), { name: "ZodError" });
  const [first, retry] = await Promise.all([createInquiry(input, session), createInquiry(input, session)]);
  assert.deepEqual(first, retry);
  await assert.rejects(createInquiry({ ...input, source: "Phone" }, session), { code: "CONFLICT" });
  await assert.rejects(createInquiry({ ...input, requestId: randomUUID() }, session), { code: "CONFLICT" });
  const update = { id: first.id, version: 1, requestId: randomUUID(), ownerId: user.id };
  await assert.rejects(changeInquiry({ ...update, status: "OFFERED" }, session), { code: "RULE_VIOLATION" });
  await changeInquiry({ ...update, status: "CONTACTED", notes: "Spoke by phone." }, session);
  await assert.rejects(changeInquiry({ ...update, requestId: randomUUID(), status: "CONTACTED" }, session), { code: "CONFLICT" });
  await changeInquiry({ ...update, requestId: randomUUID(), version: 2, status: "OFFERED" }, session);
  const resident = await db.resident.create({ data: { code: "TEST-LINK", phone: "+9779840001234", fullName: input.fullName } });
  const link = { ...update, version: 3, status: "CONVERTED", residentCode: resident.code };
  const outcomes = await Promise.allSettled([0,1].map(() => changeInquiry({ ...link, requestId: randomUUID() }, session)));
  assert.equal(outcomes.filter(result => result.status === "fulfilled").length, 1);
  const queue = await inquiryQueue(session, { status: "CONVERTED", name: "परीक्षण" });
  assert.equal(queue.rows[0].code, resident.code);
  assert.equal(queue.rows[0].history.length, 4);
  assert.equal(await db.auditLog.count({ where: { entityId: first.id } }), 4);
  await assert.rejects(db.sql`DELETE FROM "InquiryEvent" WHERE "inquiryId" = ${first.id}`, /append-only/);
  const web = { ...input, requestId: randomUUID(), ownerId: user.id, hostelId: "untrusted", phone: "+61234567890" };
  await createPublicInquiry(web, user);
  const [row] = (await inquiryQueue(session, { status: "NEW" })).rows;
  assert.equal(row.source, "Website");
  assert.equal(row.ownerId, null);
  assert.equal(await createPublicInquiry({ ...web, requestId: randomUUID() }, user), null);
  const followup = { id: row.id, ownerId: user.id, requestId: randomUUID(), version: 1 };
  await changeInquiry({ ...followup, status: "CONTACTED" }, session);
  await changeInquiry({ ...followup, version: 2, requestId: randomUUID(), status: "WAITLISTED" }, session);
  const [bed, alternative] = await getAssignableBeds({ hostelId: hostel.id });
  const admission = admissionSchema.parse({
    inquiry: { id: row.id, version: 3, requestId: randomUUID() },
    personal: { fullName: web.fullName, phone: web.phone, gender: "MALE" },
    addresses: { permanent: {}, current: {}, currentSameAsPermanent: true },
    guardian: { fullName: "Test guardian", relation: "Guardian", phone: "9840012345" },
    identification: { identificationType: "PASSPORT", identificationNumber: "DEMO-0001" },
    allocation: { hostelId: hostel.id, bedId: bed.id }, meals: {},
    stay: { admissionDate: "2026-08-01", monthlyRent: bed.monthlyRent },
    billing: { firstDueDate: "2026-08-01" },
  });
  session.permissions.add("rooms.bed.assign");
  const admitted = await admitResident(admission, session);
  const [linked] = (await inquiryQueue(session, { name: web.phone })).rows;
  assert.equal(linked.status, "CONVERTED");
  assert.equal(linked.code, admitted.resident.code);
  assert.equal(await db.resident.count({ where: { phone: web.phone } }), 1);
  await assert.rejects(db.bedAssignment.create({ data: {
    stayId: admitted.stay.id, bedId: alternative.id, assignedFrom: new Date("2026-08-05"),
    releasedAt: new Date("2026-08-09"), status: "RELEASED", monthlyRent: bed.monthlyRent,
  } }), { code: "23P01", constraint: "BedAssignment_stay_interval" });
  const secondStay = await db.stay.create({ data: {
    residentId: resident.id, hostelId: hostel.id, code: "TEST-SECOND", status: "ACTIVE",
    admissionDate: new Date("2026-08-01"), monthlyRent: alternative.monthlyRent,
  } });
  await assert.rejects(db.bedAssignment.create({ data: {
    stayId: secondStay.id, bedId: bed.id, assignedFrom: new Date("2026-08-03"),
    releasedAt: new Date("2026-08-06"), status: "RELEASED", monthlyRent: bed.monthlyRent,
  } }), { code: "23P01", constraint: "BedAssignment_bed_interval" });
  console.log("FR-STY-001 verified overlapping assignment intervals for both stays and beds.");
  console.log("FR-RES-001 verified inquiry controls, consent, version conflicts, duplicate prevention, history and concurrent linking.");
} finally {
  await db.close();
}
