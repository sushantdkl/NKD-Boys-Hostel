"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import {
  signIn,
  signOut,
  requireSession,
  hashPassword,
  verifyPassword,
} from "@/lib/server/auth";
import { recordAudit } from "@/lib/server/audit";
import { toFailure, ok, invalid } from "@/lib/server/result";

/* ==========================================================================
   AUTH SERVER ACTIONS

   These are the boundary. They validate, call the domain layer, and return the
   standard envelope. No business logic lives in the login component.
   ========================================================================== */

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().min(1, "Enter your email address."),
  password: z.string().min(1, "Enter your password."),
});

/**
 * Verifies credentials and opens a session.
 * Returns `{ ok: true, data: { redirectTo } }` so the client can navigate,
 * rather than redirecting here where a thrown redirect is hard to distinguish
 * from a failure in the form's error handling.
 */
export async function loginAction(_prevState, formData) {
  try {
    const input = loginSchema.parse({
      email: formData.get("email"),
      password: formData.get("password"),
    });

    const { mustChangePassword } = await signIn(input);

    return ok({ redirectTo: mustChangePassword ? "/admin/change-password" : "/admin" });
  } catch (error) {
    const failure = toFailure(error).body;
    /* Hand the email back so a rejected attempt does not wipe what the operator
       typed. The password is deliberately never echoed. */
    failure.submitted = { email: String(formData.get("email") ?? "") };
    return failure;
  }
}

export async function logoutAction() {
  await signOut();
  redirect("/admin/login");
}

const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password."),
    newPassword: z
      .string()
      .min(10, "Use at least 10 characters.")
      .max(200)
      .refine((value) => /[a-z]/.test(value), "Include a lower-case letter.")
      .refine((value) => /[A-Z]/.test(value), "Include an upper-case letter.")
      .refine((value) => /\d/.test(value), "Include a number."),
    confirmPassword: z.string().min(1, "Confirm your new password."),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "The two passwords do not match.",
    path: ["confirmPassword"],
  })
  .refine((data) => data.newPassword !== data.currentPassword, {
    message: "Choose a password you have not used here before.",
    path: ["newPassword"],
  });

export async function changePasswordAction(_prevState, formData) {
  try {
    const session = await requireSession();
    const input = changePasswordSchema.parse({
      currentPassword: formData.get("currentPassword"),
      newPassword: formData.get("newPassword"),
      confirmPassword: formData.get("confirmPassword"),
    });

    const user = await db.user.findUniqueOrThrow({ where: { id: session.user.id } });

    if (!(await verifyPassword(user.passwordHash, input.currentPassword))) {
      throw invalid("That is not your current password.", {
        currentPassword: ["That is not your current password."],
      });
    }

    const passwordHash = await hashPassword(input.newPassword);

    await db.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: { passwordHash, mustChangePassword: false, passwordChangedAt: new Date() },
      });

      /* Every other session belonging to this user is invalidated, so a stolen
         session cannot outlive the password it was opened with. */
      await tx.session.updateMany({
        where: { userId: user.id, id: { not: session.sessionId }, revokedAt: null },
        data: { revokedAt: new Date(), revokedReason: "Password changed" },
      });

      await recordAudit({
        tx,
        session,
        action: "PASSWORD_RESET",
        entity: "User",
        entityId: user.id,
        summary: `${user.fullName} changed their own password`,
      });
    });

    return ok({ redirectTo: "/admin" });
  } catch (error) {
    return toFailure(error).body;
  }
}
