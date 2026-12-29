"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/server/auth";
import { ok, toFailure, invalid } from "@/server/result";
import { checkIn, checkOut } from "@/server/visitors/service";

export async function visitorAction(command, data) {
  try {
    const session = await requirePermission("notices.visitor.manage");
    if (!["entry","exit"].includes(command)) throw invalid("Choose a valid visitor action.");
    const visit = command === "exit" ? await checkOut(data, session) : await checkIn(data, session);
    revalidatePath("/admin/notices");
    return ok(visit);
  } catch (error) {
    return toFailure(error).body;
  }
}
