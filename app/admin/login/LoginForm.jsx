"use client";

import React, { useActionState, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { hostel } from "@/lib/hostel";
import { loginAction } from "@/lib/server/actions/auth";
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
    <div data-scope="admin" className="flex min-h-screen flex-col bg-bg text-ink lg:grid lg:grid-cols-2">
      {/* ---- brand panel ---- */}
      <aside className="relative hidden flex-col justify-between overflow-hidden p-12 lg:flex" style={{ background: "var(--nav-bg)" }}>
        <div
          className="pointer-events-none absolute inset-0 opacity-70"
          style={{
            background:
              "radial-gradient(ellipse 70% 50% at 20% 0%, rgb(56 189 248 / 0.22) 0%, transparent 60%), radial-gradient(ellipse 60% 50% at 90% 90%, rgb(13 148 136 / 0.18) 0%, transparent 55%)",
          }}
        />
        <div className="relative">
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 place-items-center rounded-xl bg-[#38bdf8] text-lg font-black text-[#04121d]">
              N
            </span>
            <div>
              <p className="text-sm font-bold text-white">{hostel.name}</p>
              <p className="text-[0.6875rem] font-semibold uppercase tracking-wider text-[#8494ab]">
                Management Console
              </p>
            </div>
          </div>
        </div>

        <div className="relative max-w-md">
          <h2 className="text-3xl font-bold leading-tight tracking-tight text-white">
            Bed-level control over every room, rate and rupee.
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-[#94a3b8]">
            Inventory, reservations, split billing, housekeeping, mess, access control and audit — one console for the
            whole property.
          </p>
          <dl className="mt-8 grid grid-cols-3 gap-4 border-t border-white/10 pt-6">
            {[
              ["22", "Rooms"],
              ["70", "Beds tracked"],
              ["4", "Floors"],
            ].map(([value, label]) => (
              <div key={label}>
                <dt className="tnum text-2xl font-bold text-white">{value}</dt>
                <dd className="mt-0.5 text-[0.6875rem] font-semibold uppercase tracking-wider text-[#8494ab]">
                  {label}
                </dd>
              </div>
            ))}
          </dl>
        </div>

        <p className="relative text-[0.6875rem] text-[#64748b]">
          {hostel.address} · Reg. {hostel.regNo}
        </p>
      </aside>

      {/* ---- form ---- */}
      <main className="flex flex-1 items-center justify-center px-5 py-12 sm:px-10">
        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden">
            <span className="grid h-11 w-11 place-items-center rounded-xl bg-brand text-lg font-black text-brand-ink">
              N
            </span>
            <p className="mt-3 text-sm font-bold text-ink">{hostel.name}</p>
            <p className="text-[0.6875rem] font-semibold uppercase tracking-wider text-muted">Management Console</p>
          </div>

          <h1 className="text-2xl font-bold tracking-tight text-ink">Staff sign in</h1>
          <p className="mt-1.5 text-sm text-muted">Use your console account to continue.</p>

          {sessionExpired && !error && (
            <p className="mt-4 flex items-start gap-2 rounded-lg bg-warn-soft px-3 py-2.5 text-xs font-medium leading-relaxed text-warn">
              <i className="fas fa-clock-rotate-left mt-0.5" />
              Your session has ended. Sign in again to carry on.
            </p>
          )}

          <form action={formAction} className="mt-7 space-y-4">
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-ink-2">Work email</span>
              <div className="relative">
                <i className="fas fa-envelope pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-faint" />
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
                <i className="fas fa-lock pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-faint" />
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
                  <i className={`fas ${show ? "fa-eye-slash" : "fa-eye"}`} />
                </button>
              </div>
              {fieldError("password") && <span className="mt-1 block text-xs text-bad">{fieldError("password")}</span>}
            </label>

            {error && !error.fields && (
              <p
                role="alert"
                className="flex items-start gap-2 rounded-lg bg-bad-soft px-3 py-2.5 text-xs font-medium leading-relaxed text-bad"
              >
                <i className="fas fa-circle-exclamation mt-0.5" />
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
                  <i className="fas fa-circle-notch fa-spin mr-2" />
                  Signing in…
                </>
              ) : (
                "Sign in to console"
              )}
            </button>
          </form>

          <p className="mt-7 flex items-start gap-2 rounded-xl border border-line bg-surface-2 p-4 text-xs leading-relaxed text-muted">
            <i className="fas fa-shield-halved mt-0.5 text-brand" />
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
        </div>
      </main>
    </div>
  );
}
