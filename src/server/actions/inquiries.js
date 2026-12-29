"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/server/auth";
import { createInquiry, changeInquiry, inquiryQueue } from "@/server/inquiries/service";
import { ok, toFailure } from "@/server/result";

export async function saveInquiryAction(input) {
  try {
    const session = await requirePermission("residents.resident.create");
    const saved = input?.id ? await changeInquiry(input, session) : await createInquiry(input, session);
    revalidatePath("/admin/residents");
    return ok(saved);
  } catch (error) {
    return toFailure(error).body;
  }
}

export async function searchInquiriesAction(filter) {
  try {
    const session = await requirePermission("residents.resident.create");
    return ok(await inquiryQueue(session, filter));
  } catch (error) {
    return toFailure(error).body;
  }
}
