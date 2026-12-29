"use client";
import type { ComponentPropsWithoutRef, ReactNode } from "react";
import Link from "next/link";
import { Glyph } from "../Glyph";

export function cx(...parts: (string | false | undefined | null)[]) {
  return parts.filter(Boolean).join(" ");
}

type ButtonProps = ComponentPropsWithoutRef<"button"> & {
  variant?: "primary" | "outline" | "ghost" | "soft" | "danger" | "dangerOutline" | "okOutline";
  size?: "sm" | "md" | "lg";
  icon?: string;
  iconRight?: string;
  href?: string;
};
type Children = { children: ReactNode; className?: string };
type Option = string | { label: string; value: string | number; disabled?: boolean };
type SelectProps = Omit<ComponentPropsWithoutRef<"select">, "onChange"> & {
  onChange?: (value: string) => void;
  options?: Option[];
};

export function Button({
  children,
  variant = "primary",
  size = "md",
  icon,
  iconRight,
  href,
  className = "",
  ...rest
}: ButtonProps) {
  const variants = {
    primary: "bg-brand text-brand-ink border-transparent hover:bg-brand-hover",
    outline: "bg-surface text-ink border-line hover:bg-surface-2",
    ghost: "bg-transparent text-muted border-transparent hover:bg-surface-2 hover:text-ink",
    soft: "bg-surface-2 text-ink border-transparent hover:bg-surface-3",
    danger: "bg-bad text-surface border-transparent hover:opacity-90",
    /* outlined destructive / affirmative, per the HMS brief */
    dangerOutline: "bg-transparent text-bad border-bad/40 hover:bg-bad-soft",
    okOutline: "bg-transparent text-ok border-ok/40 hover:bg-ok-soft",
  };
  const sizes = {
    sm: "h-8 px-2.5 text-xs gap-1.5",
    md: "h-control px-3.5 text-body gap-2",
    lg: "h-11 px-5 text-sm gap-2",
  };
  const cls = cx(
    "inline-flex flex-none items-center justify-center rounded-lg border font-semibold transition disabled:pointer-events-none disabled:opacity-50",
    variants[variant] || variants.primary,
    sizes[size],
    className,
  );

  const inner = (
    <>
      {icon && <Glyph className={`${icon}`} />}
      {children}
      {iconRight && <Glyph className={`${iconRight}`} />}
    </>
  );

  if (href) {
    return (
      <Link href={href} className={cls}>
        {inner}
      </Link>
    );
  }
  return (
    <button type="button" className={cls} {...rest}>
      {inner}
    </button>
  );
}

export function Toolbar({ children, className = "" }: Children) {
  return <div className={cx("flex flex-wrap items-center gap-2", className)}>{children}</div>;
}

/* ---- Inputs ------------------------------------------------------------- */
const FIELD_CLS =
  "w-full rounded-lg border border-line-strong bg-surface px-3 text-body text-ink placeholder:text-faint outline-none transition focus:border-line-strong focus:bg-surface";

export function SearchInput({
  value,
  onChange,
  placeholder = "Search…",
  className = "",
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}) {
  return (
    <div className={cx("relative min-w-[180px] flex-1", className)}>
      <Glyph className="glyph-Search pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-faint" />
      <input
        value={value}
        onChange={(e) => onChange?.(e.target.value)}
        type="search"
        aria-label={placeholder}
        placeholder={placeholder}
        className={cx(FIELD_CLS, "h-control")}
        style={{ paddingLeft: "2.125rem" }}
      />
    </div>
  );
}

export function Input({ className = "", ...rest }: ComponentPropsWithoutRef<"input">) {
  return <input className={cx(FIELD_CLS, "h-control", className)} {...rest} />;
}

export function Textarea({
  className = "",
  rows = 3,
  maxLength,
  value,
  ...rest
}: ComponentPropsWithoutRef<"textarea">) {
  return (
    <div>
      <textarea
        rows={rows}
        maxLength={maxLength}
        value={value}
        className={cx(FIELD_CLS, "py-2 leading-relaxed", className)}
        {...rest}
      />
      {maxLength != null && (
        <p className="tnum mt-1 text-right text-caption text-faint">
          {String(value ?? "").length}/{maxLength}
        </p>
      )}
    </div>
  );
}

export function Select({ value, onChange, options = [], className = "", ...rest }: SelectProps) {
  return (
    <select
      value={value}
      onChange={(e) => onChange?.(e.target.value)}
      className={cx(FIELD_CLS, "h-control pr-8", className)}
      {...rest}
    >
      {options.map((opt) => {
        const o = typeof opt === "string" ? { value: opt, label: opt, disabled: false } : opt;
        return (
          <option key={o.value} value={o.value} disabled={o.disabled}>
            {o.label}
          </option>
        );
      })}
    </select>
  );
}

export function Field({
  label,
  hint,
  required,
  children,
  className = "",
}: Children & { label: ReactNode; hint?: ReactNode; required?: boolean }) {
  return (
    <label className={cx("block", className)}>
      <span className="mb-1.5 block text-xs font-semibold text-ink-2">
        {label}
        {required && <span className="ml-0.5 text-bad">*</span>}
      </span>
      {children}
      {hint && <span className="mt-1 block text-caption text-muted">{hint}</span>}
    </label>
  );
}

export function FormRow({ children, cols = 2 }: Children & { cols?: 1 | 2 | 3 | 4 }) {
  const map = {
    1: "",
    2: "sm:grid-cols-2",
    3: "sm:grid-cols-2 lg:grid-cols-3",
    4: "sm:grid-cols-2 lg:grid-cols-4",
  };
  return <div className={cx("grid grid-cols-1 gap-4", map[cols])}>{children}</div>;
}

export function EmptyState({
  icon = "glyph-Inbox",
  title = "Nothing here yet",
  hint,
  children,
}: {
  icon?: string;
  title?: ReactNode;
  hint?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center px-5 py-9 text-center">
      <span className="mb-3 grid h-12 w-12 place-items-center rounded-full bg-surface-2 text-base text-faint">
        <Glyph className={`${icon}`} />
      </span>
      <p className="text-sm font-semibold text-ink">{title}</p>
      {hint && <p className="mt-1 max-w-sm text-xs leading-relaxed text-muted">{hint}</p>}
      {children && <div className="mt-4">{children}</div>}
    </div>
  );
}

export function DateRange({
  from,
  to,
  onFrom,
  onTo,
  disabled,
}: {
  from: string;
  to: string;
  onFrom: (value: string) => void;
  onTo: (value: string) => void;
  disabled?: boolean;
}) {
  return (
    <>
      <Field label="From">
        <Input
          type="date"
          value={from}
          max={to || undefined}
          disabled={disabled}
          onChange={(e) => onFrom(e.target.value)}
        />
      </Field>
      <Field label="To">
        <Input
          type="date"
          value={to}
          min={from || undefined}
          disabled={disabled}
          onChange={(e) => onTo(e.target.value)}
        />
      </Field>
    </>
  );
}
