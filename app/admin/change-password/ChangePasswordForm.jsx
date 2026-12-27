"use client";

import React, { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { hostel } from "@/lib/hostel";
import { changePasswordAction } from "@/lib/server/actions/auth";

const RULES = [
  "At least 10 characters",
  "One upper-case and one lower-case letter",
  "At least one number",
];

export default function ChangePasswordForm({ fullName, forced }) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(changePasswordAction, null);

  useEffect(() => {
    if (!state?.ok) return;
    router.replace(state.data.redirectTo);
    router.refresh();
  }, [state, router]);

  const error = state?.ok === false ? state.error : null;
  const fieldError = (name) => error?.fields?.[name]?.[0];

  return (
    <div data-scope="admin" className="grid min-h-screen place-items-center bg-bg px-5 py-12 text-ink">
      <div className="w-full max-w-sm">
        <span className="grid h-11 w-11 place-items-center rounded-xl bg-brand text-lg font-black text-brand-ink">
          N
        </span>
        <p className="mt-3 text-sm font-bold text-ink">{hostel.name}</p>

        <h1 className="mt-6 text-2xl font-bold tracking-tight text-ink">
          {forced ? "Set a new password" : "Change your password"}
        </h1>
        <p className="mt-1.5 text-sm text-muted">
          {forced
            ? `Welcome, ${fullName}. Choose your own password before continuing — the one you were issued cannot be kept.`
            : `Signed in as ${fullName}.`}
        </p>

        <form action={formAction} className="mt-7 space-y-4">
          <Field
            name="currentPassword"
            label={forced ? "Issued password" : "Current password"}
            autoComplete="current-password"
            autoFocus
            error={fieldError("currentPassword")}
          />
          <Field
            name="newPassword"
            label="New password"
            autoComplete="new-password"
            error={fieldError("newPassword")}
          />
          <Field
            name="confirmPassword"
            label="Confirm new password"
            autoComplete="new-password"
            error={fieldError("confirmPassword")}
          />

          <ul className="space-y-1 rounded-lg bg-surface-2 px-3 py-2.5 text-xs text-muted">
            {RULES.map((rule) => (
              <li key={rule} className="flex items-center gap-2">
                <i className="fas fa-circle-check text-[0.625rem] text-faint" />
                {rule}
              </li>
            ))}
          </ul>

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
                Saving…
              </>
            ) : (
              "Save password and continue"
            )}
          </button>
        </form>

        <p className="mt-5 flex items-start gap-2 text-xs leading-relaxed text-muted">
          <i className="fas fa-circle-info mt-0.5 text-brand" />
          Changing your password signs out every other device you are signed in on.
        </p>
      </div>
    </div>
  );
}

function Field({ name, label, error, ...rest }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-semibold text-ink-2">{label}</span>
      <input
        name={name}
        type="password"
        required
        aria-invalid={error ? "true" : undefined}
        className="h-11 w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink outline-none transition focus:border-brand"
        {...rest}
      />
      {error && <span className="mt-1 block text-xs text-bad">{error}</span>}
    </label>
  );
}
