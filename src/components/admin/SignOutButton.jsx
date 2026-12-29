"use client";

import { Glyph } from "@/components/admin/Glyph";
import React, { useTransition } from "react";
import { logoutAction } from "@/server/actions/auth";

/* Signing out is a state change, so it is a button invoking a server action -
   not a link. The action revokes the session row and clears the cookie, so a
   copied session token stops working immediately rather than merely losing
   its way back to the console. */
export default function SignOutButton({ children, className = "", title }) {
  const [pending, startTransition] = useTransition();

  return (
    <button
      type="button"
      title={title}
      aria-label={title || "Sign out"}
      disabled={pending}
      onClick={() => startTransition(() => logoutAction())}
      className={`${className} disabled:opacity-50`}
    >
      {pending ? <Glyph className="glyph-LoaderCircle animate-spin" /> : children}
    </button>
  );
}
