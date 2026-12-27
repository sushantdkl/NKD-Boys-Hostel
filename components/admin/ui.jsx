"use client";

/* ==========================================================================
   CONSOLE UI KIT
   Primitives for every admin module, in the reference design's language:
   neutral cards, near-black primary actions, saturated KPI icon tiles, pill
   tab strips, dense striped tables, right-hand slide-out drawers.

   Built entirely on the semantic tokens in globals.css, so one component set
   serves both the light and dark console themes with no `dark:` variants.
   ========================================================================== */

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";

export function cx(...parts) {
  return parts.filter(Boolean).join(" ");
}

/* ---- tones ---------------------------------------------------------------
   TONE       soft tinted chip  — badges, small stat pills
   ICON_TONE  saturated tile    — KPI cards, section marks
   TEXT_TONE  coloured text     — money, numbers
   ------------------------------------------------------------------------ */
const TONE = {
  brand: "bg-brand-soft text-ink",
  ok: "bg-ok-soft text-ok",
  warn: "bg-warn-soft text-warn",
  bad: "bg-bad-soft text-bad",
  info: "bg-info-soft text-info",
  violet: "bg-violet-soft text-violet",
  accent: "bg-accent-soft text-accent",
  slate: "bg-surface-2 text-muted",
};

const ICON_TONE = {
  brand: "bg-brand text-brand-ink",
  blue: "bg-tile-blue text-white",
  green: "bg-tile-green text-white",
  amber: "bg-tile-amber text-white",
  purple: "bg-tile-purple text-white",
  red: "bg-tile-red text-white",
  ok: "bg-tile-green text-white",
  warn: "bg-tile-amber text-white",
  bad: "bg-tile-red text-white",
  info: "bg-tile-blue text-white",
  violet: "bg-tile-purple text-white",
  slate: "bg-surface-3 text-muted",
};

const TEXT_TONE = {
  ok: "text-ok",
  warn: "text-warn",
  bad: "text-bad",
  info: "text-info",
  violet: "text-violet",
  accent: "text-accent",
  brand: "text-ink",
  slate: "text-ink",
  muted: "text-muted",
};

/* ---- Page header ---------------------------------------------------------
   `eyebrow` and `icon` are normally supplied by ModulePage from the nav, so a
   module's identity in the header and in the sidebar cannot drift apart.
   `meta` is a row of live figures under the blurb — the counts that tell you
   the state of the thing you just opened.
   ------------------------------------------------------------------------ */
export function PageHeader({ eyebrow, icon, title, subtitle, meta, children }) {
  return (
    <header className="mb-4 flex flex-col gap-3 border-b border-line pb-4 lg:flex-row lg:items-end lg:justify-between">
      <div className="flex min-w-0 items-start gap-3">
        {icon && (
          <span className="adm-pagehead-icon">
            <i className={`fas ${icon}`} />
          </span>
        )}
        <div className="min-w-0">
          {eyebrow && <p className="adm-eyebrow">{eyebrow}</p>}
          <h1 className="text-[1.375rem] font-bold leading-tight tracking-tight text-ink sm:text-[1.625rem]">{title}</h1>
          {subtitle && <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-muted">{subtitle}</p>}
          {meta && <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">{meta}</div>}
        </div>
      </div>
      {children && <div className="flex flex-none flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}

export function SectionTitle({ title, subtitle, children }) {
  return (
    <div className="mb-3.5 flex items-start justify-between gap-4">
      <div className="min-w-0">
        <h2 className="text-[0.9375rem] font-semibold tracking-tight text-ink">{title}</h2>
        {subtitle && <p className="mt-0.5 text-xs text-muted">{subtitle}</p>}
      </div>
      {children && <div className="flex flex-none items-center gap-2">{children}</div>}
    </div>
  );
}

/* ---- Pill tab strip -----------------------------------------------------
   The reference design's signature control. With `basePath` it renders links
   (`?tab=`), so tabs are deep-linkable from the sidebar and survive reload
   without any client state. With `onChange` it behaves as local buttons.
   ------------------------------------------------------------------------ */
export function TabStrip({ tabs = [], active, basePath, onChange, className = "" }) {
  return (
    <div className={cx("adm-tabs no-print", className)} role="tablist">
      {tabs.map((tab) => {
        const t = typeof tab === "string" ? { id: tab, label: tab } : tab;
        const on = t.id === active;
        const inner = (
          <>
            {t.icon && <i className={`fas ${t.icon} text-[0.6875rem]`} />}
            {t.label}
            {t.count != null && (
              <span className="tnum ml-0.5 rounded bg-surface-3 px-1.5 text-[0.625rem] font-bold text-muted">
                {t.count}
              </span>
            )}
          </>
        );
        if (basePath) {
          return (
            <Link
              key={t.id}
              href={`${basePath}?tab=${t.id}`}
              scroll={false}
              className="adm-tab"
              data-active={on ? "true" : "false"}
              role="tab"
              aria-selected={on}
            >
              {inner}
            </Link>
          );
        }
        return (
          <button
            key={t.id}
            type="button"
            onClick={() => onChange?.(t.id)}
            className="adm-tab"
            data-active={on ? "true" : "false"}
            role="tab"
            aria-selected={on}
          >
            {inner}
          </button>
        );
      })}
    </div>
  );
}

/** Alias kept so older call sites keep compiling. */
export const Tabs = TabStrip;

/* ---- Cards --------------------------------------------------------------- */
export function Card({ children, className = "", padded = true, as: Tag = "div", ...rest }) {
  return (
    <Tag className={cx("rounded-xl border border-line bg-surface", padded && "p-4 sm:p-5", className)} {...rest}>
      {children}
    </Tag>
  );
}

export function IconTile({ icon, tone = "blue", size = "md", className = "" }) {
  const sizes = {
    sm: "h-8 w-8 text-xs rounded-lg",
    md: "h-10 w-10 text-sm rounded-xl",
    lg: "h-12 w-12 text-base rounded-xl",
  };
  return (
    <span className={cx("grid flex-none place-items-center", sizes[size], ICON_TONE[tone] || ICON_TONE.blue, className)}>
      <i className={`fas ${icon}`} />
    </span>
  );
}

/** KPI card — uppercase label, big figure, saturated icon tile, and a hairline
 *  along the top edge in the card's own tone so a row of them reads as a row
 *  of *states* rather than a row of identical boxes. `meter` draws a bar under
 *  the figure for anything that is genuinely a proportion. */
export function StatCard({
  label,
  value,
  sub,
  icon,
  tone = "blue",
  delta,
  href,
  footer,
  meter,
  meterTone = "brand",
}) {
  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 truncate text-[0.6875rem] font-bold uppercase tracking-[0.12em] text-muted">{label}</p>
        {icon && <IconTile icon={icon} tone={tone} size="sm" />}
      </div>
      <p className="tnum mt-3 text-[1.75rem] font-bold leading-none tracking-tight text-ink">{value}</p>
      {meter != null && (
        <div className="mt-3">
          <Progress value={meter} size="sm" tone={meterTone} />
        </div>
      )}
      {(sub || delta != null) && (
        <div className="mt-2.5 flex items-center gap-2 text-xs">
          {delta != null && (
            <span
              className={cx(
                "tnum inline-flex flex-none items-center gap-1 rounded-md px-1.5 py-0.5 font-bold",
                delta >= 0 ? TONE.ok : TONE.bad
              )}
            >
              <i className={`fas fa-arrow-${delta >= 0 ? "up" : "down"} text-[0.5625rem]`} />
              {Math.abs(delta)}%
            </span>
          )}
          {sub && <span className="min-w-0 truncate text-muted">{sub}</span>}
          {href && <i className="fas fa-arrow-right adm-metric-go ml-auto flex-none text-[0.625rem] text-muted" />}
        </div>
      )}
      {footer && <div className="mt-3 border-t border-line pt-3">{footer}</div>}
    </>
  );

  return href ? (
    <Link href={href} className="adm-metric" data-tone={tone}>
      {body}
    </Link>
  ) : (
    <div className="adm-metric" data-tone={tone}>
      {body}
    </div>
  );
}

/** The compact sibling of StatCard — the tile modules use in their header
 *  strip. Sits on the card surface rather than the fill, so a row of them
 *  still reads as foreground against the console's off-white canvas. */
export function MiniStat({ label, value, tone = "slate", icon, sub }) {
  return (
    <div className="rounded-xl border border-line bg-surface px-3.5 py-3">
      <p className="flex items-center gap-1.5 text-[0.625rem] font-bold uppercase tracking-[0.1em] text-muted">
        {icon && <i className={`fas ${icon} text-[0.625rem]`} />}
        <span className="truncate">{label}</span>
      </p>
      <p className={cx("tnum mt-1.5 text-xl font-bold leading-none tracking-tight", TEXT_TONE[tone] || "text-ink")}>
        {value}
      </p>
      {sub && <p className="mt-1.5 truncate text-[0.6875rem] text-muted">{sub}</p>}
    </div>
  );
}

export function KpiRow({ children, cols = 4 }) {
  const map = {
    2: "sm:grid-cols-2",
    3: "sm:grid-cols-2 lg:grid-cols-3",
    4: "sm:grid-cols-2 xl:grid-cols-4",
    5: "sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5",
    6: "sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6",
  };
  return <div className={cx("grid grid-cols-1 gap-3", map[cols] || map[4])}>{children}</div>;
}

/* ---- Badges ------------------------------------------------------------- */

/** Soft tinted pill — the default for status and metadata. */
export function Badge({ children, tone = "slate", icon, className = "" }) {
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold",
        TONE[tone] || TONE.slate,
        className
      )}
    >
      {icon && <i className={`fas ${icon} text-[0.5625rem]`} />}
      {children}
    </span>
  );
}

/** Solid pill — the reference uses this for `active` markers and priorities. */
export function Pill({ children, tone = "dark", className = "" }) {
  const map = {
    dark: "bg-ink text-bg",
    ok: "bg-ok text-white",
    warn: "bg-warn text-white",
    bad: "bg-bad text-white",
    info: "bg-info text-white",
    violet: "bg-violet text-white",
    slate: "bg-surface-3 text-muted",
  };
  return (
    <span
      className={cx(
        "inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold capitalize",
        map[tone] || map.dark,
        className
      )}
    >
      {children}
    </span>
  );
}

/** Outlined pill — role chips, payment-method chips. */
export function Chip({ children, icon, className = "" }) {
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-line bg-surface px-2 py-0.5 text-[0.6875rem] font-medium text-ink-2",
        className
      )}
    >
      {icon && <i className={`fas ${icon} text-[0.5625rem] text-muted`} />}
      {children}
    </span>
  );
}

export function Dot({ tone = "ok", pulse = false, className = "" }) {
  const bg = {
    ok: "bg-ok",
    warn: "bg-warn",
    bad: "bg-bad",
    info: "bg-info",
    slate: "bg-faint",
    violet: "bg-violet",
    brand: "bg-ink",
    accent: "bg-accent",
  };
  return (
    <span className={cx("inline-block h-2 w-2 flex-none rounded-full", bg[tone] || bg.ok, pulse && "pulse-dot", className)} />
  );
}

/* ---- Progress ----------------------------------------------------------- */
export function Progress({ value = 0, tone = "brand", size = "md", label, right }) {
  const pct = Math.max(0, Math.min(100, Number(value) || 0));
  const bar = {
    brand: "bg-ink",
    ok: "bg-ok",
    warn: "bg-warn",
    bad: "bg-bad",
    info: "bg-info",
    violet: "bg-violet",
    accent: "bg-accent",
  };
  return (
    <div>
      {(label || right) && (
        <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
          <span className="truncate text-muted">{label}</span>
          <span className="tnum flex-none font-semibold text-ink">{right ?? `${pct.toFixed(0)}%`}</span>
        </div>
      )}
      <div className={cx("w-full overflow-hidden rounded-full bg-surface-3", size === "sm" ? "h-1.5" : size === "lg" ? "h-2.5" : "h-2")}>
        <div className={cx("h-full rounded-full transition-all", bar[tone] || bar.brand)} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

/** Multi-segment distribution bar — `segments: [{ value, tone, label }]`. */
export function StackBar({ segments = [], size = "md", legend = false }) {
  const total = segments.reduce((acc, s) => acc + (Number(s.value) || 0), 0) || 1;
  const bg = {
    ok: "bg-ok",
    warn: "bg-warn",
    bad: "bg-bad",
    info: "bg-info",
    violet: "bg-violet",
    brand: "bg-ink",
    slate: "bg-surface-3",
  };
  return (
    <div>
      <div className={cx("flex w-full overflow-hidden rounded-full bg-surface-3", size === "sm" ? "h-1.5" : "h-2")}>
        {segments.map((s, i) => (
          <div
            key={s.label || i}
            className={cx("h-full", bg[s.tone] || bg.slate)}
            style={{ width: `${((Number(s.value) || 0) / total) * 100}%` }}
            title={`${s.label}: ${s.value}`}
          />
        ))}
      </div>
      {legend && (
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5">
          {segments.map((s, i) => (
            <span key={s.label || i} className="inline-flex items-center gap-1.5 text-[0.6875rem] text-muted">
              <Dot tone={s.tone} />
              {s.label}
              <span className="tnum font-semibold text-ink">{s.value}</span>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/* ---- Buttons ------------------------------------------------------------ */
export function Button({ children, variant = "primary", size = "md", icon, iconRight, href, className = "", ...rest }) {
  const variants = {
    primary: "bg-brand text-brand-ink border-transparent hover:bg-brand-hover",
    outline: "bg-surface text-ink border-line hover:bg-surface-2",
    ghost: "bg-transparent text-muted border-transparent hover:bg-surface-2 hover:text-ink",
    soft: "bg-surface-2 text-ink border-transparent hover:bg-surface-3",
    danger: "bg-bad text-white border-transparent hover:opacity-90",
    /* outlined destructive / affirmative, per the HMS brief */
    dangerOutline: "bg-transparent text-bad border-bad/40 hover:bg-bad-soft",
    okOutline: "bg-transparent text-ok border-ok/40 hover:bg-ok-soft",
  };
  const sizes = {
    sm: "h-8 px-2.5 text-xs gap-1.5",
    md: "h-9 px-3.5 text-[0.8125rem] gap-2",
    lg: "h-11 px-5 text-sm gap-2",
  };
  const cls = cx(
    "inline-flex flex-none items-center justify-center rounded-lg border font-semibold transition disabled:pointer-events-none disabled:opacity-50",
    variants[variant] || variants.primary,
    sizes[size],
    className
  );

  const inner = (
    <>
      {icon && <i className={`fas ${icon}`} />}
      {children}
      {iconRight && <i className={`fas ${iconRight}`} />}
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

export function IconButton({ icon, label, className = "", ...rest }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      className={cx(
        "grid h-8 w-8 flex-none place-items-center rounded-lg border border-line bg-surface text-xs text-muted transition hover:border-line-strong hover:text-ink",
        className
      )}
      {...rest}
    >
      <i className={`fas ${icon}`} />
    </button>
  );
}

export function Toolbar({ children, className = "" }) {
  return <div className={cx("mb-3 flex flex-wrap items-center gap-2", className)}>{children}</div>;
}

/* ---- Inputs ------------------------------------------------------------- */
const FIELD_CLS =
  "w-full rounded-lg border border-line bg-surface-2 px-3 text-[0.8125rem] text-ink placeholder:text-faint outline-none transition focus:border-line-strong focus:bg-surface";

export function SearchInput({ value, onChange, placeholder = "Search…", className = "" }) {
  return (
    <div className={cx("relative min-w-[180px] flex-1", className)}>
      <i className="fas fa-magnifying-glass pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-faint" />
      <input
        value={value}
        onChange={(e) => onChange?.(e.target.value)}
        placeholder={placeholder}
        className={cx(FIELD_CLS, "h-9")}
        style={{ paddingLeft: "2.125rem" }}
      />
    </div>
  );
}

export function Input({ className = "", ...rest }) {
  return <input className={cx(FIELD_CLS, "h-9", className)} {...rest} />;
}

export function Textarea({ className = "", rows = 3, maxLength, value, ...rest }) {
  return (
    <div>
      <textarea rows={rows} maxLength={maxLength} value={value} className={cx(FIELD_CLS, "py-2 leading-relaxed", className)} {...rest} />
      {maxLength != null && (
        <p className="tnum mt-1 text-right text-[0.6875rem] text-faint">
          {(value || "").length}/{maxLength}
        </p>
      )}
    </div>
  );
}

export function Select({ value, onChange, options = [], className = "", ...rest }) {
  return (
    <select value={value} onChange={(e) => onChange?.(e.target.value)} className={cx(FIELD_CLS, "h-9 pr-8", className)} {...rest}>
      {options.map((opt) => {
        const o = typeof opt === "string" ? { value: opt, label: opt } : opt;
        return (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        );
      })}
    </select>
  );
}

export function Field({ label, hint, required, children, className = "" }) {
  return (
    <label className={cx("block", className)}>
      <span className="mb-1.5 block text-xs font-semibold text-ink-2">
        {label}
        {required && <span className="ml-0.5 text-bad">*</span>}
      </span>
      {children}
      {hint && <span className="mt-1 block text-[0.6875rem] text-muted">{hint}</span>}
    </label>
  );
}

export function FormRow({ children, cols = 2 }) {
  const map = { 1: "", 2: "sm:grid-cols-2", 3: "sm:grid-cols-2 lg:grid-cols-3", 4: "sm:grid-cols-2 lg:grid-cols-4" };
  return <div className={cx("grid grid-cols-1 gap-4", map[cols])}>{children}</div>;
}

export function Toggle({ checked, onChange, label, hint }) {
  return (
    <button type="button" onClick={() => onChange?.(!checked)} className="flex w-full items-center justify-between gap-4 text-left" aria-pressed={checked}>
      <span className="min-w-0">
        <span className="block text-[0.8125rem] font-semibold text-ink">{label}</span>
        {hint && <span className="mt-0.5 block text-xs leading-relaxed text-muted">{hint}</span>}
      </span>
      <span className={cx("relative h-5 w-9 flex-none rounded-full transition", checked ? "bg-ok" : "bg-surface-3")}>
        <span className={cx("absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all", checked ? "left-[1.125rem]" : "left-0.5")} />
      </span>
    </button>
  );
}

export function RadioGroup({ value, onChange, options = [], className = "", stacked = false }) {
  return (
    <div className={cx(stacked ? "flex flex-col gap-2" : "flex flex-wrap gap-2", className)}>
      {options.map((opt) => {
        const o = typeof opt === "string" ? { value: opt, label: opt } : opt;
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            disabled={o.disabled}
            title={o.disabled ? o.hint : undefined}
            onClick={() => !o.disabled && onChange?.(o.value)}
            className={cx(
              "inline-flex gap-2 rounded-lg border px-3 py-2 text-[0.8125rem] font-medium transition",
              o.hint ? "items-start text-left" : "items-center",
              stacked && "w-full",
              o.disabled
                ? "cursor-not-allowed border-line bg-surface-2 text-faint"
                : on
                  ? "border-ink bg-brand-soft text-ink"
                  : "border-line bg-surface text-muted hover:border-line-strong"
            )}
          >
            <span
              className={cx(
                "grid h-3.5 w-3.5 flex-none place-items-center rounded-full border-2",
                o.hint && "mt-0.5",
                on && !o.disabled ? "border-ink" : "border-line-strong"
              )}
            >
              {on && !o.disabled && <span className="h-1.5 w-1.5 rounded-full bg-ink" />}
            </span>
            <span className="min-w-0">
              <span className="block">{o.label}</span>
              {o.hint && <span className="mt-0.5 block text-[0.6875rem] font-normal leading-relaxed opacity-80">{o.hint}</span>}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/* ---- File upload -------------------------------------------------------
   Presentational only: the caller owns the upload and passes back state. That
   keeps this component free of any dependency on a server action while still
   being a real control rather than a decorative box.
   ------------------------------------------------------------------------ */
export function FileDrop({
  label = "Choose a file",
  hint = "JPG, PNG or PDF, up to 15 MB",
  icon = "fa-cloud-arrow-up",
  accept = "image/jpeg,image/png,image/webp,application/pdf",
  fileName,
  busy = false,
  error,
  onSelect,
  onClear,
  disabled = false,
}) {
  if (fileName) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-lg border border-line bg-surface-2 px-3 py-2.5">
        <span className="flex min-w-0 items-center gap-2 text-xs">
          <i className="fas fa-paperclip flex-none text-faint" />
          <span className="truncate text-ink">{fileName}</span>
        </span>
        {onClear && (
          <button type="button" onClick={onClear} className="flex-none text-xs text-muted transition hover:text-bad">
            Remove
          </button>
        )}
      </div>
    );
  }

  return (
    <div>
      <label
        className={cx(
          "flex items-center justify-center gap-2 rounded-lg border border-dashed px-4 py-5 text-center text-xs transition",
          disabled || busy
            ? "cursor-not-allowed border-line bg-surface-2 text-faint"
            : "cursor-pointer border-line-strong bg-surface-2 text-muted hover:border-brand hover:text-ink"
        )}
      >
        <input
          type="file"
          className="sr-only"
          accept={accept}
          disabled={disabled || busy}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onSelect?.(file);
            e.target.value = "";
          }}
        />
        {busy ? (
          <>
            <i className="fas fa-circle-notch fa-spin" />
            Uploading...
          </>
        ) : (
          <span>
            <i className={`fas ${icon} mr-2`} />
            <span className="font-semibold text-ink">{label}</span>
            <span className="mt-0.5 block text-[0.6875rem] text-muted">{hint}</span>
          </span>
        )}
      </label>
      {error && <p className="mt-1 text-xs text-bad">{error}</p>}
    </div>
  );
}

/* ---- Avatar / Money ----------------------------------------------------- */
export function Avatar({ name = "", size = "md", tone = "dark", src }) {
  const sizes = {
    xs: "h-6 w-6 text-[0.5625rem]",
    sm: "h-8 w-8 text-[0.6875rem]",
    md: "h-9 w-9 text-xs",
    lg: "h-12 w-12 text-sm",
  };
  const tones = {
    dark: "bg-ink text-bg",
    brand: "bg-ink text-bg",
    slate: "bg-surface-3 text-muted",
    ok: "bg-ok-soft text-ok",
    bad: "bg-bad-soft text-bad",
    warn: "bg-warn-soft text-warn",
    info: "bg-info-soft text-info",
    violet: "bg-violet-soft text-violet",
  };
  const letters = name
    .replace(/[^\p{L}\s]/gu, "")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || "")
    .join("");

  if (src) return <img src={src} alt={name} className={cx("flex-none rounded-full object-cover", sizes[size])} />;
  return (
    <span className={cx("grid flex-none place-items-center rounded-full font-bold", sizes[size], tones[tone] || tones.dark)} title={name}>
      {letters || "?"}
    </span>
  );
}

/** NPR amount. `compact` scales to k / L, the convention used in Nepal. */
/**
 * `exact` keeps the paisa. Use it for any figure the operator may act on or
 * reconcile - balances, instalments, invoice lines - because rounding an
 * outstanding 5,428.57 to "5,429" invites someone to collect the wrong amount.
 */
export function Money({ value, tone, compact = false, exact = false, className = "", showCurrency = true, sign = false }) {
  const n = Number(value) || 0;
  const abs = Math.abs(n);
  let body;
  if (compact && abs >= 100000) body = `${(abs / 100000).toFixed(abs >= 10000000 ? 1 : 2)}L`;
  else if (compact && abs >= 1000) body = `${(abs / 1000).toFixed(abs >= 10000 ? 0 : 1)}k`;
  else if (exact) body = abs.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  else body = abs.toLocaleString("en-IN", { maximumFractionDigits: 0 });

  return (
    <span className={cx("tnum whitespace-nowrap font-semibold", TEXT_TONE[tone] || "text-ink", className)}>
      {n < 0 ? "−" : sign ? "+" : ""}
      {showCurrency && <span className="text-[0.85em] font-medium opacity-60">NPR </span>}
      {body}
    </span>
  );
}

/* ---- Empty / placeholder ------------------------------------------------ */
export function EmptyState({ icon = "fa-inbox", title = "Nothing here yet", hint, children }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      <span className="mb-3 grid h-12 w-12 place-items-center rounded-full bg-surface-2 text-base text-faint">
        <i className={`fas ${icon}`} />
      </span>
      <p className="text-sm font-semibold text-ink">{title}</p>
      {hint && <p className="mt-1 max-w-sm text-xs leading-relaxed text-muted">{hint}</p>}
      {children && <div className="mt-4">{children}</div>}
    </div>
  );
}

/* ---- DataTable ----------------------------------------------------------
   columns: [{ key, label, width, align, sortable, sortValue, render, className }]
   Table chrome from the reference design: title row, search, CSV export,
   rows-per-page selector, striped rows, pagination.
   ------------------------------------------------------------------------ */
export function DataTable({
  columns = [],
  rows = [],
  keyField = "id",
  pageSize: initialPageSize = 10,
  initialSort,
  empty,
  onRowClick,
  className = "",
  dense = false,
  striped = true,
  title,
  actions,
  searchable = false,
  searchKeys,
  searchPlaceholder = "Search…",
  exportable = false,
  showPageSize = false,
}) {
  const [sort, setSort] = useState(initialSort || null);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(initialPageSize);
  const [query, setQuery] = useState("");

  const keys = useMemo(
    () => searchKeys || columns.filter((c) => !c.render || c.searchable).map((c) => c.key),
    [searchKeys, columns]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) =>
      keys.some((k) => {
        const v = row[k];
        return v != null && String(v).toLowerCase().includes(q);
      })
    );
  }, [rows, query, keys]);

  const sorted = useMemo(() => {
    if (!sort) return filtered;
    const col = columns.find((c) => c.key === sort.key);
    const get = col?.sortValue || ((r) => r[sort.key]);
    return [...filtered].sort((a, b) => {
      const av = get(a);
      const bv = get(b);
      if (av == null) return 1;
      if (bv == null) return -1;
      const res = typeof av === "number" && typeof bv === "number" ? av - bv : String(av).localeCompare(String(bv));
      return sort.dir === "desc" ? -res : res;
    });
  }, [filtered, sort, columns]);

  const pages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const safePage = Math.min(page, pages - 1);
  const view = pageSize ? sorted.slice(safePage * pageSize, safePage * pageSize + pageSize) : sorted;

  function toggleSort(key) {
    setSort((prev) => (prev?.key === key ? { key, dir: prev.dir === "asc" ? "desc" : "asc" } : { key, dir: "asc" }));
    setPage(0);
  }

  /* CSV from each column's sortValue or raw field, so the file carries data
     rather than rendered markup. */
  function exportCsv() {
    const head = columns.map((c) => `"${String(c.label).replace(/"/g, '""')}"`).join(",");
    const body = sorted
      .map((row) =>
        columns
          .map((c) => {
            const raw = c.sortValue ? c.sortValue(row) : row[c.key];
            return `"${String(raw ?? "").replace(/"/g, '""')}"`;
          })
          .join(",")
      )
      .join("\n");
    const blob = new Blob([`${head}\n${body}`], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(title || "export").toLowerCase().replace(/[^a-z0-9]+/g, "-")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const chrome = title || actions || searchable || exportable;

  return (
    <div className={cx("overflow-hidden rounded-xl border border-line bg-surface", className)}>
      {chrome && (
        <div className="flex flex-col gap-3 border-b border-line px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          {title && <h3 className="flex-none text-[0.9375rem] font-semibold text-ink">{title}</h3>}
          <div className="flex flex-1 flex-wrap items-center justify-end gap-2">
            {searchable && (
              <SearchInput
                value={query}
                onChange={(v) => {
                  setQuery(v);
                  setPage(0);
                }}
                placeholder={searchPlaceholder}
                className="max-w-xs"
              />
            )}
            {exportable && (
              <Button size="sm" variant="outline" icon="fa-download" onClick={exportCsv}>
                Export
              </Button>
            )}
            {actions}
          </div>
        </div>
      )}

      {!rows.length ? (
        empty || <EmptyState />
      ) : !sorted.length ? (
        <EmptyState icon="fa-magnifying-glass" title="No matches" hint={`Nothing matches “${query}”.`} />
      ) : (
        <>
          <div className="thin-scroll overflow-x-auto">
            <table className="adm-table" data-striped={striped ? "true" : "false"}>
              <thead>
                <tr>
                  {columns.map((col) => (
                    <th
                      key={col.key}
                      data-sortable={col.sortable ? "true" : undefined}
                      onClick={col.sortable ? () => toggleSort(col.key) : undefined}
                      style={col.width ? { width: col.width } : undefined}
                      className={col.align === "right" ? "text-right" : col.align === "center" ? "text-center" : undefined}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        {col.label}
                        {col.sortable && (
                          <i
                            className={cx(
                              "fas text-[0.5rem] transition",
                              sort?.key === col.key
                                ? sort.dir === "asc"
                                  ? "fa-arrow-up text-ink"
                                  : "fa-arrow-down text-ink"
                                : "fa-sort opacity-30"
                            )}
                          />
                        )}
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {view.map((row) => (
                  <tr
                    key={row[keyField]}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                    className={onRowClick ? "cursor-pointer" : undefined}
                  >
                    {columns.map((col) => (
                      <td
                        key={col.key}
                        className={cx(
                          col.align === "right" && "text-right",
                          col.align === "center" && "text-center",
                          dense && "!py-2",
                          col.className
                        )}
                      >
                        {col.render ? col.render(row) : row[col.key] ?? "—"}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {(pages > 1 || showPageSize) && (
            <div className="flex flex-col gap-2.5 border-t border-line px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <p className="tnum text-xs text-muted">
                  {safePage * pageSize + 1}–{Math.min(sorted.length, (safePage + 1) * pageSize)} of {sorted.length}
                </p>
                {showPageSize && (
                  <label className="flex items-center gap-1.5 text-xs text-muted">
                    Rows
                    <select
                      value={pageSize}
                      onChange={(e) => {
                        setPageSize(Number(e.target.value));
                        setPage(0);
                      }}
                      className="rounded-md border border-line bg-surface px-1.5 py-0.5 text-xs font-semibold text-ink outline-none"
                    >
                      {[10, 25, 50, 100].map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
              {pages > 1 && (
                <div className="flex items-center gap-1">
                  <Button size="sm" variant="outline" icon="fa-chevron-left" disabled={safePage === 0} onClick={() => setPage(safePage - 1)} aria-label="Previous page" />
                  <span className="tnum px-2 text-xs font-semibold text-ink">
                    {safePage + 1} / {pages}
                  </span>
                  <Button size="sm" variant="outline" icon="fa-chevron-right" disabled={safePage >= pages - 1} onClick={() => setPage(safePage + 1)} aria-label="Next page" />
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

/* ---- Detail list -------------------------------------------------------- */
/**
 * Shown when a signed-in user opens a module they do not have rights to.
 *
 * The server still refuses the data - this only replaces an ugly crash page
 * with an explanation and a way back.
 */
export function NoAccess({ module = "this module", permission }) {
  return (
    <Card>
      <div className="py-8 text-center">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-warn-soft text-xl text-warn">
          <i className="fas fa-lock" />
        </span>
        <p className="mt-4 text-base font-bold text-ink">You do not have access to {module}</p>
        <p className="mx-auto mt-1.5 max-w-md text-[0.8125rem] leading-relaxed text-muted">
          Your role does not include the permission this module requires. A super admin can grant it under User
          Management.
        </p>
        {permission && (
          <p className="mt-3 inline-block rounded-md bg-surface-2 px-2 py-1 font-mono text-[0.6875rem] text-muted">
            {permission}
          </p>
        )}
        <div className="mt-5">
          <Button variant="outline" href="/admin" icon="fa-arrow-left">
            Back to the dashboard
          </Button>
        </div>
      </div>
    </Card>
  );
}

export function DetailList({ items = [], cols = 2 }) {
  const map = { 1: "", 2: "sm:grid-cols-2", 3: "sm:grid-cols-2 lg:grid-cols-3" };
  return (
    <dl className={cx("grid grid-cols-1 gap-x-6 gap-y-3.5", map[cols])}>
      {items.filter(Boolean).map(({ label, value }) => (
        <div key={label} className="min-w-0">
          <dt className="text-[0.6875rem] font-semibold uppercase tracking-wide text-muted">{label}</dt>
          <dd className="mt-0.5 text-[0.8125rem] font-medium text-ink">{value ?? "—"}</dd>
        </div>
      ))}
    </dl>
  );
}

/* ---- Feeds and lists ---------------------------------------------------- */

/** Reference design's "Recent Activities" — soft-filled rows with an icon. */
export function ActivityFeed({ items = [] }) {
  return (
    <ul className="space-y-2.5">
      {items.map((item, i) => (
        <li key={item.id || i} className="flex items-start gap-3 rounded-lg bg-surface-2 px-3 py-2.5">
          <span className={cx("mt-0.5 text-xs", TEXT_TONE[item.tone] || "text-muted")}>
            <i className={`fas ${item.icon || "fa-circle-dot"}`} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[0.8125rem] font-medium leading-snug text-ink">{item.title}</p>
            <p className="mt-0.5 text-[0.6875rem] text-muted">{item.time}</p>
          </div>
          {item.amount != null && <Money value={item.amount} tone={item.tone} compact className="text-xs" />}
        </li>
      ))}
    </ul>
  );
}

/** Reference design's "Pending Tasks" — assignee line plus priority pill. */
export function TaskList({ items = [] }) {
  const priorityTone = { high: "bad", medium: "dark", low: "slate", urgent: "bad" };
  return (
    <ul className="space-y-2.5">
      {items.map((item, i) => (
        <li key={item.id || i} className="flex items-center gap-3 rounded-lg bg-surface-2 px-3 py-2.5">
          <div className="min-w-0 flex-1">
            <p className="truncate text-[0.8125rem] font-medium text-ink">{item.title}</p>
            <p className="mt-0.5 truncate text-[0.6875rem] text-muted">Assigned to: {item.assignee}</p>
          </div>
          <Pill tone={priorityTone[item.priority] || "slate"}>{item.priority}</Pill>
        </li>
      ))}
    </ul>
  );
}

/** Generic icon + title/subtitle + right slot row. */
export function ListRow({ icon, tone = "slate", title, subtitle, right, onClick, href }) {
  const inner = (
    <>
      {icon && <IconTile icon={icon} tone={tone} size="sm" />}
      <div className="min-w-0 flex-1">
        <p className="truncate text-[0.8125rem] font-semibold text-ink">{title}</p>
        {subtitle && <p className="mt-0.5 truncate text-[0.6875rem] text-muted">{subtitle}</p>}
      </div>
      {right && <div className="flex flex-none items-center gap-2">{right}</div>}
    </>
  );
  const cls = "flex w-full items-center gap-3 rounded-lg bg-surface-2 px-3 py-2.5 text-left transition";
  if (href) {
    return (
      <Link href={href} className={cx(cls, "hover:bg-surface-3")}>
        {inner}
      </Link>
    );
  }
  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={cx(cls, "hover:bg-surface-3")}>
        {inner}
      </button>
    );
  }
  return <div className={cls}>{inner}</div>;
}

export function Timeline({ items = [] }) {
  return (
    <ol className="relative space-y-4 pl-6">
      <span className="absolute bottom-2 left-[0.3125rem] top-2 w-px bg-line" aria-hidden="true" />
      {items.map((item, i) => (
        <li key={item.id || i} className="relative">
          <span
            className={cx(
              "absolute -left-6 top-1 h-2.5 w-2.5 rounded-full ring-4 ring-surface",
              item.tone === "ok" ? "bg-ok" : item.tone === "bad" ? "bg-bad" : item.tone === "warn" ? "bg-warn" : "bg-ink"
            )}
          />
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-[0.8125rem] font-semibold text-ink">{item.title}</p>
            <span className="text-[0.6875rem] text-faint">{item.time}</span>
          </div>
          {item.text && <p className="mt-0.5 text-xs leading-relaxed text-muted">{item.text}</p>}
        </li>
      ))}
    </ol>
  );
}

/** Quick-action grid from the reference dashboard. */
export function QuickActions({ items = [] }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
      {items.map((item) => (
        <Link
          key={item.label}
          href={item.href}
          className="flex flex-col items-center justify-center gap-2 rounded-xl border border-line bg-surface px-3 py-5 text-center transition hover:border-line-strong hover:bg-surface-2"
        >
          <i className={`fas ${item.icon} text-base text-ink`} />
          <span className="text-[0.8125rem] font-medium text-ink">{item.label}</span>
        </Link>
      ))}
    </div>
  );
}

/* ---- Chart card --------------------------------------------------------- */
export function ChartCard({ title, subtitle, height, children, actions, className = "" }) {
  return (
    <Card className={className}>
      <SectionTitle title={title} subtitle={subtitle}>
        {actions}
      </SectionTitle>
      <div style={height ? { height } : undefined}>{children}</div>
    </Card>
  );
}

/* ---- Overlays ----------------------------------------------------------- */
function useLockScroll(open) {
  useEffect(() => {
    if (!open) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);
}

function useEscape(open, onClose) {
  useEffect(() => {
    if (!open) return undefined;
    function onKey(e) {
      if (e.key === "Escape") onClose?.();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
}

export function Modal({ open, onClose, title, subtitle, children, footer, width = "max-w-lg" }) {
  useLockScroll(open);
  useEscape(open, onClose);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[90] flex items-end justify-center sm:items-center sm:p-6" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className={cx("rise relative w-full overflow-hidden rounded-t-2xl border border-line bg-surface shadow-lift sm:rounded-2xl", width)}>
        <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-3.5">
          <div className="min-w-0">
            <h3 className="text-[0.9375rem] font-semibold text-ink">{title}</h3>
            {subtitle && <p className="mt-0.5 text-xs text-muted">{subtitle}</p>}
          </div>
          <button type="button" onClick={onClose} className="flex-none text-muted transition hover:text-ink" aria-label="Close">
            <i className="fas fa-xmark" />
          </button>
        </div>
        <div className="thin-scroll max-h-[70vh] overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line bg-surface-2 px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}

/** Right-hand slide-out for detail views. */
export function Drawer({ open, onClose, title, subtitle, children, footer, width = "max-w-md" }) {
  useLockScroll(open);
  useEscape(open, onClose);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[90]" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <aside className={cx("absolute inset-y-0 right-0 flex w-full flex-col border-l border-line bg-surface shadow-lift", width)}>
        <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
          <div className="min-w-0">
            <h3 className="text-[0.9375rem] font-semibold text-ink">{title}</h3>
            {subtitle && <p className="mt-0.5 text-xs text-muted">{subtitle}</p>}
          </div>
          <button type="button" onClick={onClose} className="flex-none text-muted transition hover:text-ink" aria-label="Close">
            <i className="fas fa-xmark" />
          </button>
        </div>
        <div className="thin-scroll flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line bg-surface-2 px-5 py-3">{footer}</div>}
      </aside>
    </div>
  );
}

/** Confirmation prompt for destructive actions. */
export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = "Yes, continue",
  cancelLabel = "No, go back",
  tone = "danger",
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      width="max-w-sm"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {cancelLabel}
          </Button>
          <Button variant={tone} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <p className="flex items-start gap-2.5 text-[0.8125rem] leading-relaxed text-ink-2">
        <i className="fas fa-triangle-exclamation mt-0.5 flex-none text-warn" />
        <span>{message}</span>
      </p>
    </Modal>
  );
}

/** Success panel shown after a wizard or flow completes. */
export function SuccessPanel({ title, message, children }) {
  return (
    <div className="py-4 text-center">
      <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-ok-soft text-xl text-ok">
        <i className="fas fa-check" />
      </span>
      <p className="mt-4 text-base font-bold text-ink">{title}</p>
      {message && <p className="mx-auto mt-1.5 max-w-sm text-[0.8125rem] leading-relaxed text-muted">{message}</p>}
      {children && <div className="mt-5">{children}</div>}
    </div>
  );
}

/* ---- Wizard rail -------------------------------------------------------- */
export function StepRail({ steps = [], current = 0, onJump }) {
  return (
    <ol className="thin-scroll flex gap-1.5 overflow-x-auto pb-1">
      {steps.map((step, i) => {
        const done = i < current;
        const on = i === current;
        return (
          <li key={step} className="flex-none">
            <button
              type="button"
              onClick={onJump && i <= current ? () => onJump(i) : undefined}
              disabled={!onJump || i > current}
              className={cx(
                "flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition",
                on ? "border-ink bg-brand text-brand-ink" : done ? "border-line bg-surface text-ink hover:bg-surface-2" : "border-line bg-surface-2 text-faint"
              )}
            >
              <span
                className={cx(
                  "grid h-4 w-4 flex-none place-items-center rounded-full text-[0.5625rem]",
                  on ? "bg-brand-ink text-brand" : done ? "bg-ok text-white" : "bg-surface-3 text-muted"
                )}
              >
                {done ? <i className="fas fa-check" /> : i + 1}
              </span>
              {step}
            </button>
          </li>
        );
      })}
    </ol>
  );
}

/* ---- Toast -------------------------------------------------------------- */

/** Minimal transient notice. `useToast()` returns `[toast, push]`. */
export function useToast(timeout = 2600) {
  const [toast, setToast] = useState(null);
  useEffect(() => {
    if (!toast) return undefined;
    const id = setTimeout(() => setToast(null), timeout);
    return () => clearTimeout(id);
  }, [toast, timeout]);
  /* Callers use either push("Saved") or push({ message, tone }). Accepting
     both keeps a mistyped call from rendering an object as a React child. */
  const push = (input, tone = "ok") => {
    const next = typeof input === "string" ? { message: input, tone } : { tone, ...input };
    setToast({ ...next, seq: (toast?.seq || 0) + 1 });
  };
  return [toast, push];
}

export function Toast({ toast }) {
  if (!toast) return null;
  const icons = { ok: "fa-circle-check", bad: "fa-circle-exclamation", warn: "fa-triangle-exclamation", info: "fa-circle-info" };
  return (
    <div className="fixed bottom-5 left-1/2 z-[110] -translate-x-1/2" role="status" aria-live="polite">
      <div className="rise flex items-center gap-2.5 rounded-xl border border-line bg-surface px-4 py-2.5 shadow-lift">
        <i className={cx("fas text-sm", icons[toast.tone] || icons.ok, TEXT_TONE[toast.tone] || "text-ok")} />
        <span className="text-[0.8125rem] font-medium text-ink">{toast.message}</span>
      </div>
    </div>
  );
}

/* ---- Colour-coded room / bed grid --------------------------------------
   `cells: [{ id, label, sub, state: "free"|"part"|"full"|"off", href, title }]`
   ------------------------------------------------------------------------ */
export function CellGrid({ cells = [], onSelect }) {
  return (
    <div className="adm-grid">
      {cells.map((cell) => {
        const inner = (
          <>
            {cell.label}
            {cell.sub && <small>{cell.sub}</small>}
          </>
        );
        if (cell.href) {
          return (
            <Link key={cell.id} href={cell.href} className="adm-cell" data-state={cell.state} title={cell.title}>
              {inner}
            </Link>
          );
        }
        return (
          <button
            key={cell.id}
            type="button"
            onClick={onSelect ? () => onSelect(cell) : undefined}
            className="adm-cell"
            data-state={cell.state}
            title={cell.title}
          >
            {inner}
          </button>
        );
      })}
    </div>
  );
}

export function GridLegend({ items }) {
  const legend =
    items || [
      { state: "free", label: "Available" },
      { state: "part", label: "Partly filled" },
      { state: "full", label: "Full" },
      { state: "off", label: "Out of service" },
    ];
  const toneOf = { free: "ok", part: "warn", full: "bad", off: "slate" };
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1.5">
      {legend.map((l) => (
        <span key={l.state} className="inline-flex items-center gap-1.5 text-[0.6875rem] font-medium text-muted">
          <Dot tone={toneOf[l.state]} />
          {l.label}
          {l.count != null && <span className="tnum font-bold text-ink">{l.count}</span>}
        </span>
      ))}
    </div>
  );
}

/* ---- Month calendar ----------------------------------------------------
   `days: [{ day, mark: "present"|"absent"|"leave"|"future"|"pad" }]`
   ------------------------------------------------------------------------ */
export function MonthCalendar({ days = [], startPad = 0, labels = ["S", "M", "T", "W", "T", "F", "S"] }) {
  return (
    <div>
      <div className="adm-cal-head">
        {labels.map((l, i) => (
          <span key={`${l}-${i}`}>{l}</span>
        ))}
      </div>
      <div className="adm-cal">
        {Array.from({ length: startPad }, (_, i) => (
          <span key={`pad-${i}`} className="adm-cal-day" data-mark="pad" />
        ))}
        {days.map((d) => (
          <span key={d.day} className="adm-cal-day" data-mark={d.mark} title={d.title}>
            {d.day}
          </span>
        ))}
      </div>
    </div>
  );
}
