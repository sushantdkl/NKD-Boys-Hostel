"use server";

import { headers } from "next/headers";
import { requestScope } from "@/server/platform/scope";
import { limitAttempts, clientAddress } from "@/server/platform/rate-limit";
import { createPublicInquiry } from "@/server/inquiries/service";
import { toFailure, ok, fail } from "@/server/result";

export async function submitInquiry(data) {
  try {
    const scope = await requestScope();
    await limitAttempts("website", clientAddress(await headers()), 10);
    await createPublicInquiry({
      requestId: data.requestId, fullName: data.fullName, phone: data.phone,
      consent: data.consent === "on", expectedStart: data.expectedStart || undefined,
      notes: data.notes, roomTypeId: data.roomTypeId || undefined,
    }, scope);
    return ok();
  } catch (error) {
    const { body, status } = toFailure(error);
    if (status === 422 || status === 429) return body;
    return fail("UNAVAILABLE", "We couldn’t save your inquiry. Please retry or call the hostel.");
  }
}
