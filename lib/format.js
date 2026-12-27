/* ==========================================================================
   Formatting + date helpers.

   Pure and deterministic apart from `today()`, which reads the clock. Anything
   that renders a relative date is therefore server-rendered: these pages are
   dynamic (they read the session and the database), so there is no static
   markup for a clock reading to drift away from.
   ========================================================================== */

/* The prototype pinned "today" to a fixed date so its seeded demo data always
   looked current. The console now reads live records, so the real date is the
   honest one. Computed per call rather than at module load, because a
   long-running server process would otherwise keep reporting the day it
   started on. */
export const today = () => new Date().toISOString().slice(0, 10);

export const FISCAL_YEAR = "2083/84 BS";
export const CURRENCY = "NPR";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/**
 * 12000 -> "NPR 12,000"
 *
 * `exact: true` keeps the paisa. Use it wherever amounts are meant to add up in
 * front of the reader - payment schedules, invoice lines, receipts. Rounding to
 * whole rupees there makes an exactly reconciled ladder look like it is out by
 * a few rupees, which is worse than the extra two digits.
 */
export function money(value, { compact = false, sign = false, exact = false, currency = CURRENCY } = {}) {
  const n = Number(value) || 0;
  const abs = Math.abs(n);
  let body;
  if (compact && abs >= 100000) body = `${(abs / 100000).toFixed(abs >= 1000000 ? 1 : 2)}L`;
  else if (compact && abs >= 1000) body = `${(abs / 1000).toFixed(abs >= 10000 ? 0 : 1)}k`;
  else if (exact) body = abs.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  else body = abs.toLocaleString("en-IN", { maximumFractionDigits: 0 });
  const prefix = n < 0 ? "−" : sign && n > 0 ? "+" : "";
  return `${prefix}${currency} ${body}`;
}

/** Money that must visibly add up. Shorthand for `money(v, { exact: true })`. */
export const exactMoney = (value) => money(value, { exact: true });

/** Bare grouped number, no currency. */
export function num(value, digits = 0) {
  return (Number(value) || 0).toLocaleString("en-IN", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function pct(value, digits = 0) {
  return `${(Number(value) || 0).toFixed(digits)}%`;
}

/** "2026-08-21" -> "21 Aug 2026" */
export function fmtDate(iso, { withYear = true, weekday = false } = {}) {
  if (!iso) return "—";
  const [y, m, d] = String(iso).slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return String(iso);
  const base = `${String(d).padStart(2, "0")} ${MONTHS[m - 1]}${withYear ? ` ${y}` : ""}`;
  return weekday ? `${DAYS[dayIndex(iso)]}, ${base}` : base;
}

/** "2026-08" -> "Aug 2026" */
export function fmtMonth(iso) {
  if (!iso) return "—";
  const [y, m] = String(iso).slice(0, 7).split("-").map(Number);
  return `${MONTHS[(m || 1) - 1]} ${y}`;
}

/** "14:30" -> "2:30 PM" */
export function fmtTime(hhmm) {
  if (!hhmm) return "—";
  const [h, m] = String(hhmm).split(":").map(Number);
  const suffix = h >= 12 ? "PM" : "AM";
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}:${String(m || 0).padStart(2, "0")} ${suffix}`;
}

export function fmtDateTime(iso, hhmm) {
  return `${fmtDate(iso)} · ${fmtTime(hhmm)}`;
}

/** Days between two ISO dates (b - a). */
export function daysBetween(a, b) {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
}

/** Signed day offset from today. Negative = past. */
export function daysFromToday(iso) {
  return daysBetween(today(), iso);
}

export function addDays(iso, delta) {
  const t = Date.parse(`${iso}T00:00:00Z`) + delta * 86400000;
  return new Date(t).toISOString().slice(0, 10);
}

export function addMonths(iso, delta) {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  const total = (y * 12 + (m - 1)) + delta;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  const last = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
  return `${ny}-${String(nm).padStart(2, "0")}-${String(Math.min(d, last)).padStart(2, "0")}`;
}

export function dayIndex(iso) {
  return new Date(`${iso}T00:00:00Z`).getUTCDay();
}

export function dayName(iso) {
  return DAYS[dayIndex(iso)];
}

/** "3 days ago" / "in 5 days", relative to today. */
export function relDays(iso) {
  const d = daysFromToday(iso);
  if (d === 0) return "today";
  if (d === -1) return "yesterday";
  if (d === 1) return "tomorrow";
  if (d < 0) return `${Math.abs(d)} days ago`;
  return `in ${d} days`;
}

/** Minutes-ago style stamp for feeds. */
export function relTime(mins) {
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const h = Math.floor(mins / 60);
  if (h < 24) return `${h} hr${h > 1 ? "s" : ""} ago`;
  const d = Math.floor(h / 24);
  return `${d} day${d > 1 ? "s" : ""} ago`;
}

export function initials(name = "") {
  return name
    .replace(/[^\p{L}\s]/gu, "")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || "")
    .join("");
}

/** Last N month keys ending at the given month, e.g. ["2026-03", ...] */
export function lastMonths(count, endIso = today()) {
  const out = [];
  for (let i = count - 1; i >= 0; i--) out.push(addMonths(`${endIso.slice(0, 7)}-01`, -i).slice(0, 7));
  return out;
}

/** Deterministic 0..1 pseudo-random from a string seed (replaces Math.random). */
export function seeded(seed) {
  let h = 2166136261;
  const s = String(seed);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 100000) / 100000;
}

/** Deterministic pick from a list. */
export function pick(list, seed) {
  return list[Math.floor(seeded(seed) * list.length) % list.length];
}

/** Deterministic integer in [min, max]. */
export function seededInt(seed, min, max) {
  return min + Math.floor(seeded(seed) * (max - min + 1));
}

export function sum(list, fn = (x) => x) {
  return list.reduce((acc, item) => acc + (Number(fn(item)) || 0), 0);
}

export function groupBy(list, fn) {
  return list.reduce((acc, item) => {
    const key = fn(item);
    (acc[key] ||= []).push(item);
    return acc;
  }, {});
}

export function countBy(list, fn) {
  return list.reduce((acc, item) => {
    const key = fn(item);
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});
}

export function maskId(value = "") {
  const s = String(value);
  if (s.length <= 4) return "••••";
  return `${"•".repeat(Math.max(4, s.length - 4))}${s.slice(-4)}`;
}

export function slug(text = "") {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}
