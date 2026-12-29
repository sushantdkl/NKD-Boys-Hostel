"use client";

import { Glyph } from "@/components/admin/Glyph";
import Image from "next/image";
import { createPortal } from "react-dom";
import { Modal } from "./core/Overlay";
import { Button, cx } from "./core/Controls";
export {
  cx,
  Button,
  Toolbar,
  SearchInput,
  Input,
  Textarea,
  Select,
  Field,
  FormRow,
  EmptyState,
  DateRange,
} from "./core/Controls";
export { DataTable } from "./core/DataTable";
export { Drawer, Modal } from "./core/Overlay";
export { SectionTitle, PageHeader } from "./core/Heading";
import React, { useEffect, useState, useRef } from "react";
import Link from "next/link";

export { StatCard, MiniStat, KpiRow, Badge } from "./core/Metrics";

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

export function TabStrip({ tabs = [], active, basePath, onChange, className = "" }) {
  const strip = useRef(null);
  useEffect(() => {
    const el = strip.current?.querySelector('[data-active="true"]');
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const bounds = strip.current.getBoundingClientRect();
    if (rect.left < bounds.left || rect.right > bounds.right) {
      strip.current.scrollLeft += rect.left - bounds.left - (bounds.width - rect.width) / 2;
    }
  }, [active]);
  return (
    <div ref={strip} className={cx("adm-tabs no-print", className)} role="group" aria-label="Views">
      {tabs.map((tab) => {
        const t = typeof tab === "string" ? { id: tab, label: tab } : tab;
        const on = t.id === active;
        const inner = (
          <>
            {t.icon && <Glyph className={`${t.icon} text-caption`} />}
            {t.label}
            {t.count != null && (
              <span className="tnum ml-0.5 rounded bg-surface-3 px-1.5 text-caption font-bold text-muted">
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
              aria-current={on ? "page" : undefined}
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
            aria-pressed={on}
          >
            {inner}
          </button>
        );
      })}
    </div>
  );
}

export function Card({ children, className = "", padded = true, as: Tag = "div", ...rest }) {
  return (
    <Tag className={cx("rounded-xl border border-line bg-surface", padded && "p-4", className)} {...rest}>
      {children}
    </Tag>
  );
}

export function Chip({ children, icon, className = "" }) {
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-line bg-surface px-2 py-0.5 text-caption font-medium text-ink-2",
        className,
      )}
    >
      {icon && <Glyph className={`${icon} text-caption text-muted`} />}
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
    <span
      className={cx(
        "inline-block h-2 w-2 flex-none rounded-full",
        bg[tone] || bg.ok,
        pulse && "pulse-dot",
        className,
      )}
    />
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
      <div
        className={cx(
          "w-full overflow-hidden rounded-full bg-surface-3",
          size === "sm" ? "h-1.5" : size === "lg" ? "h-2.5" : "h-2",
        )}
      >
        <div
          className={cx("h-full rounded-full transition-all", bar[tone] || bar.brand)}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export function Toggle({ checked, onChange, label, hint }) {
  return (
    <button
      type="button"
      onClick={() => onChange?.(!checked)}
      className="flex w-full items-center justify-between gap-4 text-left"
      aria-pressed={checked}
    >
      <span className="min-w-0">
        <span className="block text-body font-semibold text-ink">{label}</span>
        {hint && <span className="mt-0.5 block text-xs leading-relaxed text-muted">{hint}</span>}
      </span>
      <span
        className={cx("relative h-5 w-9 flex-none rounded-full transition", checked ? "bg-ok" : "bg-surface-3")}
      >
        <span
          className={cx(
            "absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all",
            checked ? "left-[1.125rem]" : "left-0.5",
          )}
        />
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
              "inline-flex gap-2 rounded-lg border px-3 py-2 text-body font-medium transition",
              o.hint ? "items-start text-left" : "items-center",
              stacked && "w-full",
              o.disabled
                ? "cursor-not-allowed border-line bg-surface-2 text-faint"
                : on
                  ? "border-ink bg-brand-soft text-ink"
                  : "border-line bg-surface text-muted hover:border-line-strong",
            )}
          >
            <span
              className={cx(
                "grid h-3.5 w-3.5 flex-none place-items-center rounded-full border-2",
                o.hint && "mt-0.5",
                on && !o.disabled ? "border-ink" : "border-line-strong",
              )}
            >
              {on && !o.disabled && <span className="h-1.5 w-1.5 rounded-full bg-ink" />}
            </span>
            <span className="min-w-0">
              <span className="block">{o.label}</span>
              {o.hint && (
                <span className="mt-0.5 block text-caption font-normal leading-relaxed opacity-80">{o.hint}</span>
              )}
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
  icon = "glyph-CloudUpload",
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
          <Glyph className="glyph-Paperclip flex-none text-faint" />
          <span className="truncate text-ink">{fileName}</span>
        </span>
        {onClear && (
          <button
            type="button"
            onClick={onClear}
            className="flex-none text-xs text-muted transition hover:text-bad"
          >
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
            : "cursor-pointer border-line-strong bg-surface-2 text-muted hover:border-brand hover:text-ink",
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
            <Glyph className="glyph-LoaderCircle animate-spin" />
            Uploading...
          </>
        ) : (
          <span>
            <Glyph className={`${icon} mr-2`} />
            <span className="font-semibold text-ink">{label}</span>
            <span className="mt-0.5 block text-caption text-muted">{hint}</span>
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
    xs: "h-6 w-6 text-caption",
    sm: "h-8 w-8 text-caption",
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

  if (src)
    return (
      <Image
        width={48}
        height={48}
        unoptimized
        src={src}
        alt={name}
        className={cx("flex-none rounded-full object-cover", sizes[size])}
      />
    );
  return (
    <span
      className={cx(
        "grid flex-none place-items-center rounded-full font-bold",
        sizes[size],
        tones[tone] || tones.dark,
      )}
      title={name}
    >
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
export function Money({
  value,
  tone,
  compact = false,
  exact = false,
  className = "",
  showCurrency = true,
  sign = false,
}) {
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
          <Glyph className="glyph-Lock" />
        </span>
        <p className="mt-4 text-base font-bold text-ink">You do not have access to {module}</p>
        <p className="mx-auto mt-1.5 max-w-md text-body leading-relaxed text-muted">
          Your role does not include the permission this module requires. A super admin can grant it under User
          Management.
        </p>
        {permission && (
          <p className="mt-3 inline-block rounded-md bg-surface-2 px-2 py-1 font-mono text-caption text-muted">
            {permission}
          </p>
        )}
        <div className="mt-5">
          <Button variant="outline" href="/admin" icon="glyph-ArrowLeft">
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
          <dt className="text-caption font-semibold tracking-normal text-muted">{label}</dt>
          <dd className="mt-0.5 text-body font-medium text-ink">{value ?? "—"}</dd>
        </div>
      ))}
    </dl>
  );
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
              item.tone === "ok"
                ? "bg-ok"
                : item.tone === "bad"
                  ? "bg-bad"
                  : item.tone === "warn"
                    ? "bg-warn"
                    : "bg-ink",
            )}
          />
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-body font-semibold text-ink">{item.title}</p>
            <span className="text-caption text-faint">{item.time}</span>
          </div>
          {item.text && <p className="mt-0.5 text-xs leading-relaxed text-muted">{item.text}</p>}
        </li>
      ))}
    </ol>
  );
}

/* ---- Overlays ----------------------------------------------------------- */
/** Confirmation prompt for destructive actions. */
export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  message,
  pending = false,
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
          <Button variant={tone} onClick={onConfirm} disabled={pending} aria-busy={pending}>
            {pending ? "Working…" : confirmLabel}
          </Button>
        </>
      }
    >
      <p className="flex items-start gap-2.5 text-body leading-relaxed text-ink-2">
        <Glyph className="glyph-TriangleAlert mt-0.5 flex-none text-warn" />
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
        <Glyph className="glyph-Check" />
      </span>
      <p className="mt-4 text-base font-bold text-ink">{title}</p>
      {message && <p className="mx-auto mt-1.5 max-w-sm text-body leading-relaxed text-muted">{message}</p>}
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
                on
                  ? "border-ink bg-brand text-brand-ink"
                  : done
                    ? "border-line bg-surface text-ink hover:bg-surface-2"
                    : "border-line bg-surface-2 text-faint",
              )}
            >
              <span
                className={cx(
                  "grid h-4 w-4 flex-none place-items-center rounded-full text-caption",
                  on ? "bg-brand-ink text-brand" : done ? "bg-ok text-surface" : "bg-surface-3 text-muted",
                )}
              >
                {done ? <Glyph className="glyph-Check" /> : i + 1}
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
  const [host, setHost] = useState(null);
  useEffect(() => {
    if (!toast) return;
    const update = () =>
      setHost(
        [...document.querySelectorAll("dialog[open]")].at(-1) ??
          document.querySelector(".adm-shell") ??
          document.body,
      );
    update();
    const observer = new MutationObserver(update);
    observer.observe(document.body, { subtree: true, childList: true, attributeFilter: ["open"] });
    return () => observer.disconnect();
  }, [toast]);
  if (!toast || !host) return null;
  const icons = {
    ok: "glyph-CircleCheck",
    bad: "glyph-CircleAlert",
    warn: "glyph-TriangleAlert",
    info: "glyph-Info",
  };
  return createPortal(
    <div
      className="fixed bottom-5 w-max max-w-[90vw] left-1/2 z-[110] -translate-x-1/2"
      role={toast.tone === "bad" ? "alert" : "status"}
    >
      <div className="rise flex items-center gap-2.5 rounded-xl border border-line bg-surface px-4 py-2.5 shadow-lift">
        <Glyph className={cx("text-sm", icons[toast.tone] || icons.ok, TEXT_TONE[toast.tone] || "text-ok")} />
        <span className="text-body font-medium text-ink">{toast.message}</span>
      </div>
    </div>,
    host,
  );
}

export function GridLegend({ items }) {
  const legend = items || [
    { state: "free", label: "Available" },
    { state: "part", label: "Partly filled" },
    { state: "full", label: "Full" },
    { state: "off", label: "Out of service" },
  ];
  const toneOf = {
    free: "ok",
    part: "warn",
    full: "bad",
    off: "slate",
    dirty: "info",
    strip: "info",
    maint: "warn",
  };
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1.5">
      {legend.map((l) => (
        <span key={l.state} className="inline-flex items-center gap-1.5 text-caption font-medium text-muted">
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
