import test from "node:test";
import assert from "node:assert/strict";
import { contactPhone, inquirySchema, transitions } from "./rules.js";

test("FR-RES-004 normalizes local and international contacts", () => {
  assert.equal(contactPhone.parse("984 123 4567"), "+9779841234567");
  assert.equal(contactPhone.parse("+44 20 1234 5678"), "+442012345678");
  assert.equal(contactPhone.safeParse("+977123").success, false);
});

test("FR-RES-001 rejects impossible dates and prevents reopening converted inquiries", () => {
  assert.equal(inquirySchema.shape.expectedStart.safeParse("2027-02-29").success, false);
  assert.equal(transitions.CONVERTED, undefined);
  assert.ok(transitions.OFFERED.includes("CONVERTED"));
});
