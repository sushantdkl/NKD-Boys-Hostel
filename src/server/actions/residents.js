"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/server/db";
import { requirePermission, sessionHas } from "@/server/auth";
import { recordAudit } from "@/server/audit";
import { ok, toFailure, notFound, invalid } from "@/server/result";
import { storeUpload } from "@/server/storage";
import { admissionSchema, checkoutSchema, matchSchema, transferSchema } from "@/lib/validation/residents";
import { cuid } from "@/lib/validation/common";
import { admitResident, previewAdmission } from "@/server/residents/admission";
import { findMatches } from "@/server/residents/identity";
import { getResidentDetail } from "@/server/residents/queries";
import { checkoutResident, getCheckoutPreview, transferBed } from "@/server/residents/checkout";

/* ==========================================================================
   RESIDENT SERVER ACTIONS

   The boundary between the console and the domain. Each one:
     1. checks a permission on the SERVER (never trusting the hidden button),
     2. re-validates the whole payload with Zod,
     3. delegates to a domain service that owns the transaction,
     4. returns the standard envelope.
   ========================================================================== */

/** Admits a resident. The wizard posts the whole payload; nothing is partial. */
export async function admitResidentAction(payload) {
  try {
    const session = await requirePermission("residents.resident.create");
    await requirePermission("rooms.bed.assign");
    const input = admissionSchema.parse(payload);
    if (input.resolution?.residentId) await requirePermission("residents.resident.update");
    const result = await admitResident(input, session);

    revalidatePath("/admin/residents");
    revalidatePath("/admin/rooms");
    revalidatePath("/admin");

    return ok(result);
  } catch (error) {
    return toFailure(error).body;
  }
}

/** Existing residents who may be the applicant. Returns no ID numbers or full phones. */
export async function findMatchesAction(payload) {
  try {
    const session = await requirePermission("residents.resident.create");
    await requirePermission("residents.resident.view");
    const matches = await findMatches(db, matchSchema.parse(payload));
    const billing = sessionHas(session, "billing.invoice.view");
    return ok(matches.map(match => ({ ...match, hasDues: billing ? match.hasDues : null })));
  } catch (error) {
    return toFailure(error).body;
  }
}

/** Priced preview for the wizard's Preview step. Reads only. */
export async function previewAdmissionAction(payload) {
  try {
    await requirePermission("residents.resident.create");
    const input = admissionSchema.parse(payload);
    return ok(await previewAdmission(input));
  } catch (error) {
    return toFailure(error).body;
  }
}

/** What the operator sees before confirming a checkout. */
export async function checkoutPreviewAction(stayId) {
  try {
    await requirePermission("residents.resident.checkout");
    return ok(await getCheckoutPreview(cuid.parse(stayId)));
  } catch (error) {
    return toFailure(error).body;
  }
}

/** Closes a stay and releases the bed. */
export async function checkoutResidentAction(payload) {
  try {
    const session = await requirePermission("residents.resident.checkout");
    const input = checkoutSchema.parse(payload);
    const result = await checkoutResident(input, session);

    revalidatePath("/admin/residents");
    revalidatePath("/admin/rooms");
    revalidatePath("/admin");

    return ok(result);
  } catch (error) {
    return toFailure(error).body;
  }
}

/** Moves an open stay to a different bed. */
export async function transferBedAction(payload) {
  try {
    const session = await requirePermission("rooms.bed.assign");
    await requirePermission("rooms.bed.release");
    const input = transferSchema.parse(payload);
    const result = await transferBed(input, session);

    revalidatePath("/admin/residents");
    revalidatePath("/admin/rooms");

    return ok(result);
  } catch (error) {
    return toFailure(error).body;
  }
}

/** The full resident record for the detail drawer. */
export async function residentDetailAction(residentId) {
  try {
    const session = await requirePermission("residents.resident.view");
    const detail = await getResidentDetail(cuid.parse(residentId));
    if (!detail) throw notFound("Resident");
    const documents = sessionHas(session, "residents.document.view");
    const billing = sessionHas(session, "billing.invoice.view");
    if (!documents) {
      Object.assign(detail, {
        guardians: [], documents: [], addresses: [], notes: null, bloodGroup: null,
        dateOfBirth: null, alternatePhone: null, emergencyContactName: null,
        emergencyContactPhone: null, emergencyContactRelation: null, photoId: null,
      });
    }
    if (!billing) {
      Object.assign(detail, { invoices: [], outstanding: null, monthlyRent: null });
      for (const stay of detail.stays) {
        Object.assign(stay, {
          monthlyRent: null, securityDeposit: null, outstandingAtCheckout: null,
          checkedOutWithDues: null, checkoutRemarks: null, mealPlans: [],
        });
      }
    }
    await recordAudit({ session, action: "EXPORT", entity: "Resident", entityId: detail.id,
      summary: "Viewed resident details", metadata: { documents, billing, access: "detail" } });
    return ok(detail);
  } catch (error) {
    return toFailure(error).body;
  }
}

/* --------------------------------------------------------------------------
   Documents
   -------------------------------------------------------------------------- */

const uploadSchema = z.object({
  kind: z.enum([
    "RESIDENT_PHOTO",
    "IDENTIFICATION",
    "GUARDIAN_DOCUMENT",
    "COLLEGE_ID",
    "ADMISSION_AGREEMENT",
    "LEAVE_APPLICATION",
    "REMOVAL_PROOF",
    "OTHER",
  ]),
});

/**
 * Stores an upload and returns its FileAttachment id, so the wizard can carry a
 * reference rather than posting bytes with every step.
 */
export async function uploadDocumentAction(formData) {
  try {
    const session = await requirePermission(["residents.document.manage", "residents.resident.create"]);
    const { kind } = uploadSchema.parse({ kind: formData.get("kind") });

    const file = await storeUpload({
      file: formData.get("file"),
      kind,
      uploadedById: session.user.id,
    });

    return ok({
      id: file.id,
      name: file.originalName,
      mimeType: file.mimeType,
      sizeBytes: file.sizeBytes,
    });
  } catch (error) {
    return toFailure(error).body;
  }
}

const verifySchema = z.object({
  documentId: cuid,
  decision: z.enum(["VERIFIED", "REJECTED"]),
  reason: z.string().trim().max(500).optional(),
});

export async function verifyDocumentAction(payload) {
  try {
    const session = await requirePermission("residents.document.verify");
    const input = verifySchema.parse(payload);

    if (input.decision === "REJECTED" && !input.reason) {
      throw invalid("Give a reason for rejecting the document.", {
        reason: ["Give a reason for rejecting the document."],
      });
    }

    const document = await db.residentDocument.findUnique({
      where: { id: input.documentId },
      include: { resident: { select: { fullName: true } } },
    });
    if (!document) throw notFound("Document");

    await db.transaction(async (tx) => {
      await tx.residentDocument.update({
        where: { id: input.documentId },
        data: {
          verificationStatus: input.decision,
          verifiedAt: new Date(),
          verifiedById: session.user.id,
          rejectionReason: input.decision === "REJECTED" ? input.reason : null,
        },
      });

      await recordAudit({
        tx,
        session,
        action: "UPDATE",
        entity: "ResidentDocument",
        entityId: input.documentId,
        summary: `${input.decision === "VERIFIED" ? "Verified" : "Rejected"} ${document.kind
          .toLowerCase()
          .replace(/_/g, " ")} for ${document.resident?.fullName ?? "a guardian"}`,
        metadata: { decision: input.decision, reason: input.reason ?? null },
      });
    });

    revalidatePath("/admin/residents");
    return ok({ documentId: input.documentId, decision: input.decision });
  } catch (error) {
    return toFailure(error).body;
  }
}

/* --------------------------------------------------------------------------
   Resident record edits
   -------------------------------------------------------------------------- */

const notesSchema = z.object({
  residentId: cuid,
  notes: z.string().trim().max(4000),
});

export async function updateResidentNotesAction(payload) {
  try {
    const session = await requirePermission("residents.resident.update");
    const input = notesSchema.parse(payload);

    const before = await db.resident.findUnique({ where: { id: input.residentId } });
    if (!before) throw notFound("Resident");

    await db.transaction(async (tx) => {
      const after = await tx.resident.update({
        where: { id: input.residentId },
        data: { notes: input.notes },
      });
      await recordAudit({
        tx,
        session,
        action: "UPDATE",
        entity: "Resident",
        entityId: input.residentId,
        summary: `Updated notes for ${before.fullName}`,
        before: { notes: before.notes },
        after: { notes: after.notes },
      });
    });

    revalidatePath("/admin/residents");
    return ok({ residentId: input.residentId });
  } catch (error) {
    return toFailure(error).body;
  }
}
