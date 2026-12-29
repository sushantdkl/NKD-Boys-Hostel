"use client";

import { Glyph } from "@/components/admin/Glyph";
import React, { useActionState, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Brand } from "@/components/Brand";
import { ThemeToggle } from "@/components/ThemeProvider";
import { loginAction } from "@/server/actions/auth";
import { safeInternalPath } from "@/lib/nav";

/* Sign-in is a real authentication boundary: credentials go to a server action,
   which verifies an Argon2id hash, opens a database-backed session and sets an
   httpOnly cookie. Nothing about the outcome is decided on the client. */
export default function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [state, formAction, pending] = useActionState(loginAction, null);
  const [show, setShow] = useState(false);

  /* Never trust `?next=`; see safeInternalPath for why. */
  const nextPath = safeInternalPath(searchParams?.get("next"));
  /* Set when the console bounced us here because the session behind the cookie
     had expired or been revoked. Worth saying out loud - otherwise being thrown
     back to a blank sign-in form mid-task looks like the app lost the request. */
  const sessionExpired = searchParams?.has("expired");

  useEffect(() => {
    if (!state?.ok) return;
    const target = state.data.redirectTo === "/admin" && nextPath ? nextPath : state.data.redirectTo;
    router.replace(target);
    /* The console is a server component tree; refresh so it re-renders with the
       new session rather than a cached signed-out shell. */
    router.refresh();
  }, [state, nextPath, router]);

  const error = state?.ok === false ? state.error : null;
  const fieldError = (name) => error?.fields?.[name]?.[0];

  return (
    <div data-scope="admin" className="grid min-h-dvh place-items-center bg-bg px-4 py-8">
      <main className="w-full max-w-md rounded-panel border border-line bg-surface p-6 sm:p-8">
        <div className="mb-7 flex items-center gap-3">
          <Brand consoleMode />
          <ThemeToggle className="ml-auto" />
        </div>
        <h1 className="text-title font-semibold tracking-tight text-ink">Staff sign in</h1>
        <p className="mt-1.5 text-sm text-muted">Use your console account to continue.</p>

        {sessionExpired && !error && (
          <p className="mt-4 flex items-start gap-2 rounded-lg bg-warn-soft px-3 py-2.5 text-xs font-medium leading-relaxed text-warn">
            <Glyph className="glyph-History mt-0.5" />
            Your session has ended. Sign in again to carry on.
          </p>
        )}

        <form action={formAction} className="mt-7 space-y-4">
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-ink-2">Work email</span>
            <div className="relative">
              <Glyph className="glyph-Mail pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-faint" />
              <input
                name="email"
                type="email"
                required
                autoComplete="username"
                autoFocus
                defaultValue={state?.submitted?.email ?? ""}
                aria-invalid={fieldError("email") ? "true" : undefined}
                className="h-11 w-full rounded-lg border border-line bg-surface pl-9 pr-3 text-sm text-ink outline-none transition focus:border-brand"
                placeholder="you@nkdboyshostel.com.np"
              />
            </div>
            {fieldError("email") && <span className="mt-1 block text-xs text-bad">{fieldError("email")}</span>}
          </label>

          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-ink-2">Password</span>
            <div className="relative">
              <Glyph className="glyph-Lock pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-faint" />
              <input
                name="password"
                type={show ? "text" : "password"}
                required
                autoComplete="current-password"
                aria-invalid={fieldError("password") ? "true" : undefined}
                className="h-11 w-full rounded-lg border border-line bg-surface pl-9 pr-10 text-sm text-ink outline-none transition focus:border-brand"
                placeholder="Your password"
              />
              <button
                type="button"
                onClick={() => setShow((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-faint transition hover:text-ink"
                aria-label={show ? "Hide password" : "Show password"}
              >
                <Glyph className={`${show ? "glyph-EyeOff" : "glyph-Eye"}`} />
              </button>
            </div>
            {fieldError("password") && (
              <span className="mt-1 block text-xs text-bad">{fieldError("password")}</span>
            )}
          </label>

          {error && !error.fields && (
            <p
              role="alert"
              className="flex items-start gap-2 rounded-lg bg-bad-soft px-3 py-2.5 text-xs font-medium leading-relaxed text-bad"
            >
              <Glyph className="glyph-CircleAlert mt-0.5" />
              {error.message}
            </p>
          )}

          <button
            type="submit"
            disabled={pending}
            className="h-11 w-full rounded-lg bg-brand text-sm font-bold text-brand-ink transition hover:bg-brand-hover disabled:opacity-60"
          >
            {pending ? (
              <>
                <Glyph className="glyph-LoaderCircle animate-spin mr-2" />
                Signing in…
              </>
            ) : (
              "Sign in to console"
            )}
          </button>
        </form>

        <p className="mt-7 flex items-start gap-2 rounded-xl border border-line bg-surface-2 p-4 text-xs leading-relaxed text-muted">
          <Glyph className="glyph-ShieldCheck mt-0.5 text-brand" />
          <span>
            Console accounts are created by a super admin. After five failed attempts an account locks for 15
            minutes.
          </span>
        </p>

        <p className="mt-6 text-center text-xs text-muted">
          <Link href="/" className="font-semibold text-brand hover:underline">
            ← Back to public website
          </Link>
        </p>
      </main>
    </div>
  );
}
