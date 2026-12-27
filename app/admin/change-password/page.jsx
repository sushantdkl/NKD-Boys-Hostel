import React from "react";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/server/auth";
import ChangePasswordForm from "./ChangePasswordForm";

/* Deliberately outside the (console) layout: that layout redirects here when
   `mustChangePassword` is set, so nesting inside it would loop. */
export default async function ChangePasswordPage() {
  const session = await getSession();
  if (!session) redirect("/admin/login?expired=1");

  return (
    <ChangePasswordForm
      fullName={session.user.fullName}
      forced={session.user.mustChangePassword}
    />
  );
}
