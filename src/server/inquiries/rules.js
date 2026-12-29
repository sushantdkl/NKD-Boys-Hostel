import { z } from "zod";

export const statuses = ["NEW", "CONTACTED", "WAITLISTED", "OFFERED", "CONVERTED", "DECLINED", "CLOSED"];
export const transitions = {
  NEW: ["CONTACTED", "DECLINED", "CLOSED"],
  CONTACTED: ["WAITLISTED", "OFFERED", "DECLINED", "CLOSED"],
  WAITLISTED: ["OFFERED", "CONVERTED", "DECLINED", "CLOSED"],
  OFFERED: ["WAITLISTED", "CONVERTED", "DECLINED", "CLOSED"],
};

// Normalize Nepal mobile numbers and accept other international numbers in E.164 syntax.
export const contactPhone = z.string().trim().max(35)
  .transform(value => value.replace(/[\s()\-]/g, ""))
  .transform(value => /^(?:977)?9[678]\d{8}$/.test(value) ? "+977" + value.slice(-10) : value)
  .refine(value => /^\+9779[678]\d{8}$/.test(value) || /^\+(?!977)[1-9]\d{7,14}$/.test(value),
    "Enter a Nepal mobile number or an international number with + and country code.");

const id = z.string().trim().min(1).max(80);
const notes = z.string().trim().max(1000).default("");
export const inquirySchema = z.object({
  requestId: z.uuid(),
  hostelId: id,
  roomTypeId: id.optional(),
  ownerId: id.optional(),
  fullName: z.string().trim().min(2).max(120),
  phone: contactPhone,
  source: z.string().trim().min(1).max(80),
  expectedStart: z.iso.date().optional(),
  notes,
  consent: z.literal(true, { error: "Record consent before saving an inquiry." }),
});

export const changeSchema = z.object({
  requestId: z.uuid(),
  id: z.uuid(),
  version: z.number().int().positive(),
  status: z.enum(statuses),
  ownerId: id,
  residentCode: id.optional(),
  notes,
}).refine(data => !["DECLINED", "CLOSED"].includes(data.status) || data.notes.length >= 3,
  { path: ["notes"], message: "Give a reason for closing this inquiry." });
