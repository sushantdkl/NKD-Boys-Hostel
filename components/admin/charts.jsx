/* ==========================================================================
   SVG CHARTS
   Hand-rolled rather than Recharts / Chart.js on purpose:

   · renders inside server components (no client boundary, no hydration risk
     against the deterministic pinned-date dataset)
   · colours are CSS custom properties, so light/dark re-theming is free and
     needs no JS
   · prints cleanly
   · zero new dependencies

   Every chart is a pure function of its props. No state, no effects.
   ========================================================================== */

import React from "react";

/* tone → CSS custom property. Resolved by the browser at paint, so charts
   follow the active theme and scope automatically. */
const C = {
  blue: "var(--tile-blue, #3b82f6)",
  green: "var(--tile-green, #22c55e)",
  amber: "var(--tile-amber, #eab308)",
  purple: "var(--tile-purple, #a855f7)",
  red: "var(--tile-red, #ef4444)",
  teal: "var(--accent-2, #0d9488)",
  ok: "var(--ok)",
  warn: "var(--warn)",
  bad: "var(--bad)",
  info: "var(--info)",
  violet: "var(--violet)",
  accent: "var(--accent)",
  brand: "var(--ink)",
  slate: "var(--surface-3)",
  muted: "var(--muted)",
};

export const chartTone = (tone) => C[tone] || C.blue;

/** Default rotation for series that don't name their own tones. */
export const SERIES = ["blue", "green", "amber", "purple", "red", "teal"];

const GRID = "var(--line)";
const TICK = "var(--muted)";

function niceMax(value) {
  if (value <= 0) return 1;
  const mag = 10 ** Math.floor(Math.log10(value));
  const norm = value / mag;
  const step = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10;
  return step * mag;
}

function shortNum(n) {
  const abs = Math.abs(n);
  if (abs >= 10000000) return `${(n / 10000000).toFixed(1)}Cr`;
  if (abs >= 100000) return `${(n / 100000).toFixed(abs >= 1000000 ? 0 : 1)}L`;
  if (abs >= 1000) return `${(n / 1000).toFixed(abs >= 10000 ? 0 : 1)}k`;
  return String(Math.round(n));
}

/* ==========================================================================
   Donut — occupancy splits, fee collection, meal mix
   `segments: [{ label, value, tone }]`
   ========================================================================== */
export function Donut({
  segments = [],
  size = 148,
  thickness = 16,
  centerValue,
  centerLabel,
  gap = 2,
  className = "",
}) {
  const total = segments.reduce((acc, s) => acc + (Number(s.value) || 0), 0);
  const r = (size - thickness) / 2;
  const cx = size / 2;
  const circumference = 2 * Math.PI * r;

  /* Each arc starts where the previous one ended, so the running total is
     accumulated in a plain loop rather than mutated from inside a callback. */
  const arcs = [];
  for (let i = 0, offset = 0; i < segments.length; i += 1) {
    const s = segments[i];
    const value = Number(s.value) || 0;
    const frac = total > 0 ? value / total : 0;
    const len = Math.max(0, frac * circumference - (segments.length > 1 ? gap : 0));
    arcs.push({
      key: s.label || i,
      colour: chartTone(s.tone || SERIES[i % SERIES.length]),
      dash: `${len} ${circumference - len}`,
      offset: -offset,
      label: s.label,
      value,
      pct: frac * 100,
    });
    offset += frac * circumference;
  }

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className={className} role="img" aria-label={centerLabel || "Donut chart"}>
      <circle cx={cx} cy={cx} r={r} fill="none" stroke={GRID} strokeWidth={thickness} />
      <g transform={`rotate(-90 ${cx} ${cx})`}>
        {arcs.map((a) => (
          <circle
            key={a.key}
            cx={cx}
            cy={cx}
            r={r}
            fill="none"
            stroke={a.colour}
            strokeWidth={thickness}
            strokeDasharray={a.dash}
            strokeDashoffset={a.offset}
            strokeLinecap="butt"
          >
            <title>{`${a.label}: ${a.value} (${a.pct.toFixed(1)}%)`}</title>
          </circle>
        ))}
      </g>
      {(centerValue != null || centerLabel) && (
        <>
          {centerValue != null && (
            <text
              x={cx}
              y={centerLabel ? cx - 2 : cx + 5}
              textAnchor="middle"
              fill="var(--ink)"
              fontSize={size / 5.2}
              fontWeight="700"
              style={{ fontVariantNumeric: "tabular-nums" }}
            >
              {centerValue}
            </text>
          )}
          {centerLabel && (
            <text x={cx} y={cx + size / 8} textAnchor="middle" fill={TICK} fontSize={size / 13} fontWeight="600">
              {centerLabel}
            </text>
          )}
        </>
      )}
    </svg>
  );
}

/** Legend rows for a donut: swatch, label, value, share. */
export function ChartLegend({ segments = [], showPct = true, format }) {
  const total = segments.reduce((acc, s) => acc + (Number(s.value) || 0), 0) || 1;
  return (
    <ul className="space-y-2">
      {segments.map((s, i) => (
        <li key={s.label || i} className="flex items-center gap-2.5 text-xs">
          <span
            className="h-2.5 w-2.5 flex-none rounded-sm"
            style={{ background: chartTone(s.tone || SERIES[i % SERIES.length]) }}
          />
          <span className="min-w-0 flex-1 truncate text-muted">{s.label}</span>
          <span className="tnum flex-none font-bold text-ink">{format ? format(s.value) : s.value}</span>
          {showPct && (
            <span className="tnum w-10 flex-none text-right text-faint">{((s.value / total) * 100).toFixed(0)}%</span>
          )}
        </li>
      ))}
    </ul>
  );
}

/* ==========================================================================
   Area / line chart — trends over months or days
   `series: [{ label, tone, points: number[] }]`, `labels: string[]`
   ========================================================================== */
export function AreaChart({
  series = [],
  labels = [],
  height = 220,
  width = 640,
  money = false,
  showGrid = true,
  showDots = true,
  fill = true,
  yTicks = 4,
  className = "",
}) {
  const pad = { top: 12, right: 10, bottom: 26, left: 44 };
  const w = width;
  const h = height;
  const innerW = w - pad.left - pad.right;
  const innerH = h - pad.top - pad.bottom;

  const flat = series.flatMap((s) => s.points || []);
  const max = niceMax(Math.max(1, ...flat));
  const count = Math.max(1, labels.length || (series[0]?.points?.length ?? 1));
  const stepX = count > 1 ? innerW / (count - 1) : 0;

  const x = (i) => pad.left + i * stepX;
  const y = (v) => pad.top + innerH - (Math.max(0, v) / max) * innerH;

  const ticks = Array.from({ length: yTicks + 1 }, (_, i) => (max / yTicks) * i);

  return (
    <svg viewBox={`0 0 ${w} ${h}`} width="100%" height={h} className={className} preserveAspectRatio="none" role="img">
      {showGrid &&
        ticks.map((t) => (
          <g key={t}>
            <line x1={pad.left} x2={w - pad.right} y1={y(t)} y2={y(t)} stroke={GRID} strokeWidth="1" />
            <text x={pad.left - 7} y={y(t) + 3.5} textAnchor="end" fill={TICK} fontSize="9.5" style={{ fontVariantNumeric: "tabular-nums" }}>
              {money ? shortNum(t) : Math.round(t)}
            </text>
          </g>
        ))}

      {series.map((s, si) => {
        const pts = s.points || [];
        const colour = chartTone(s.tone || SERIES[si % SERIES.length]);
        const line = pts.map((v, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(2)},${y(v).toFixed(2)}`).join(" ");
        const area = `${line} L${x(pts.length - 1).toFixed(2)},${y(0)} L${x(0).toFixed(2)},${y(0)} Z`;
        const gid = `nkd-area-${si}-${(s.label || "s").replace(/[^a-z0-9]/gi, "")}`;
        return (
          <g key={s.label || si}>
            {fill && (
              <>
                <defs>
                  <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={colour} stopOpacity="0.22" />
                    <stop offset="100%" stopColor={colour} stopOpacity="0.02" />
                  </linearGradient>
                </defs>
                <path d={area} fill={`url(#${gid})`} />
              </>
            )}
            <path d={line} fill="none" stroke={colour} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            {showDots &&
              pts.map((v, i) => (
                <circle key={i} cx={x(i)} cy={y(v)} r="2.6" fill="var(--surface)" stroke={colour} strokeWidth="1.8">
                  <title>{`${labels[i] ?? i}: ${money ? shortNum(v) : v}`}</title>
                </circle>
              ))}
          </g>
        );
      })}

      {labels.map((l, i) => (
        <text key={`${l}-${i}`} x={x(i)} y={h - 8} textAnchor="middle" fill={TICK} fontSize="9.5">
          {l}
        </text>
      ))}
    </svg>
  );
}

/* ==========================================================================
   Vertical bar chart — revenue by month, complaints by category
   `bars: [{ label, value, tone }]`
   ========================================================================== */
export function BarChart({ bars = [], height = 220, width = 640, money = false, showValues = false, yTicks = 4, className = "" }) {
  const pad = { top: 14, right: 10, bottom: 28, left: 44 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const max = niceMax(Math.max(1, ...bars.map((b) => Number(b.value) || 0)));
  const slot = innerW / Math.max(1, bars.length);
  const barW = Math.max(6, Math.min(38, slot * 0.58));
  const ticks = Array.from({ length: yTicks + 1 }, (_, i) => (max / yTicks) * i);
  const y = (v) => pad.top + innerH - (Math.max(0, v) / max) * innerH;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} width="100%" height={height} className={className} preserveAspectRatio="none" role="img">
      {ticks.map((t) => (
        <g key={t}>
          <line x1={pad.left} x2={width - pad.right} y1={y(t)} y2={y(t)} stroke={GRID} strokeWidth="1" />
          <text x={pad.left - 7} y={y(t) + 3.5} textAnchor="end" fill={TICK} fontSize="9.5" style={{ fontVariantNumeric: "tabular-nums" }}>
            {money ? shortNum(t) : Math.round(t)}
          </text>
        </g>
      ))}

      {bars.map((b, i) => {
        const value = Number(b.value) || 0;
        const bx = pad.left + slot * i + (slot - barW) / 2;
        const by = y(value);
        const bh = Math.max(1, pad.top + innerH - by);
        return (
          <g key={b.label || i}>
            <rect x={bx} y={by} width={barW} height={bh} rx="4" fill={chartTone(b.tone || "blue")}>
              <title>{`${b.label}: ${money ? shortNum(value) : value}`}</title>
            </rect>
            {showValues && (
              <text x={bx + barW / 2} y={by - 4} textAnchor="middle" fill="var(--ink)" fontSize="9" fontWeight="700" style={{ fontVariantNumeric: "tabular-nums" }}>
                {money ? shortNum(value) : value}
              </text>
            )}
            <text x={bx + barW / 2} y={height - 9} textAnchor="middle" fill={TICK} fontSize="9.5">
              {b.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/* ==========================================================================
   Grouped bar chart — e.g. income vs expense per month
   `groups: [{ label, values: number[] }]`, `series: [{ label, tone }]`
   ========================================================================== */
export function GroupedBarChart({ groups = [], series = [], height = 230, width = 640, money = true, yTicks = 4, className = "" }) {
  const pad = { top: 14, right: 10, bottom: 28, left: 44 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const flat = groups.flatMap((g) => g.values || []);
  const max = niceMax(Math.max(1, ...flat));
  const slot = innerW / Math.max(1, groups.length);
  const n = Math.max(1, series.length);
  const barW = Math.max(4, Math.min(18, (slot * 0.62) / n));
  const ticks = Array.from({ length: yTicks + 1 }, (_, i) => (max / yTicks) * i);
  const y = (v) => pad.top + innerH - (Math.max(0, v) / max) * innerH;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} width="100%" height={height} className={className} preserveAspectRatio="none" role="img">
      {ticks.map((t) => (
        <g key={t}>
          <line x1={pad.left} x2={width - pad.right} y1={y(t)} y2={y(t)} stroke={GRID} strokeWidth="1" />
          <text x={pad.left - 7} y={y(t) + 3.5} textAnchor="end" fill={TICK} fontSize="9.5" style={{ fontVariantNumeric: "tabular-nums" }}>
            {money ? shortNum(t) : Math.round(t)}
          </text>
        </g>
      ))}

      {groups.map((g, gi) => {
        const groupW = barW * n + 2 * (n - 1);
        const startX = pad.left + slot * gi + (slot - groupW) / 2;
        return (
          <g key={g.label || gi}>
            {(g.values || []).map((v, si) => {
              const value = Number(v) || 0;
              const bx = startX + si * (barW + 2);
              const by = y(value);
              return (
                <rect key={si} x={bx} y={by} width={barW} height={Math.max(1, pad.top + innerH - by)} rx="3" fill={chartTone(series[si]?.tone || SERIES[si % SERIES.length])}>
                  <title>{`${g.label} · ${series[si]?.label ?? si}: ${money ? shortNum(value) : value}`}</title>
                </rect>
              );
            })}
            <text x={pad.left + slot * gi + slot / 2} y={height - 9} textAnchor="middle" fill={TICK} fontSize="9.5">
              {g.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/* ==========================================================================
   Horizontal bars — rankings with long labels
   `bars: [{ label, value, tone, note }]`
   ========================================================================== */
export function HBarChart({ bars = [], money = false, format, className = "" }) {
  const max = Math.max(1, ...bars.map((b) => Number(b.value) || 0));
  return (
    <ul className={`space-y-3 ${className}`}>
      {bars.map((b, i) => {
        const value = Number(b.value) || 0;
        return (
          <li key={b.label || i}>
            <div className="mb-1 flex items-baseline justify-between gap-3 text-xs">
              <span className="min-w-0 truncate font-medium text-ink-2">{b.label}</span>
              <span className="tnum flex-none font-bold text-ink">
                {format ? format(value) : money ? shortNum(value) : value}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-surface-3">
              <div
                className="h-full rounded-full"
                style={{ width: `${(value / max) * 100}%`, background: chartTone(b.tone || SERIES[i % SERIES.length]) }}
              />
            </div>
            {b.note && <p className="mt-1 text-[0.6875rem] text-faint">{b.note}</p>}
          </li>
        );
      })}
    </ul>
  );
}

/* ==========================================================================
   Sparkline — inline trend inside a KPI tile
   ========================================================================== */
export function Sparkline({ values = [], tone = "blue", width = 108, height = 30, fill = true, className = "" }) {
  if (!values.length) return null;
  const max = Math.max(...values);
  const min = Math.min(...values);
  const span = max - min || 1;
  const stepX = values.length > 1 ? width / (values.length - 1) : 0;
  const colour = chartTone(tone);
  const y = (v) => height - 2 - ((v - min) / span) * (height - 5);
  const line = values.map((v, i) => `${i === 0 ? "M" : "L"}${(i * stepX).toFixed(2)},${y(v).toFixed(2)}`).join(" ");
  const gid = `nkd-spark-${tone}-${values.length}-${Math.round(max)}`;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} width={width} height={height} className={className} role="img" aria-hidden="true">
      {fill && (
        <>
          <defs>
            <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={colour} stopOpacity="0.28" />
              <stop offset="100%" stopColor={colour} stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={`${line} L${width},${height} L0,${height} Z`} fill={`url(#${gid})`} />
        </>
      )}
      <path d={line} fill="none" stroke={colour} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/* ==========================================================================
   Radial gauge — single percentage, e.g. collection rate
   ========================================================================== */
export function Gauge({ value = 0, size = 120, thickness = 12, tone = "green", label, className = "" }) {
  const pct = Math.max(0, Math.min(100, Number(value) || 0));
  const r = (size - thickness) / 2;
  const cx = size / 2;
  const cy = size / 2 + size * 0.1;
  const circumference = Math.PI * r; // half circle
  const len = (pct / 100) * circumference;

  return (
    <svg viewBox={`0 0 ${size} ${size * 0.72}`} width="100%" height={size * 0.72} className={className} role="img">
      <g transform={`rotate(180 ${cx} ${cy})`}>
        <circle cx={cx} cy={cy} r={r} fill="none" stroke={GRID} strokeWidth={thickness} strokeDasharray={`${circumference} ${circumference * 2}`} strokeLinecap="round" />
        <circle cx={cx} cy={cy} r={r} fill="none" stroke={chartTone(tone)} strokeWidth={thickness} strokeDasharray={`${len} ${circumference * 2}`} strokeLinecap="round" />
      </g>
      <text x={cx} y={cy - size * 0.06} textAnchor="middle" fill="var(--ink)" fontSize={size / 4.6} fontWeight="700" style={{ fontVariantNumeric: "tabular-nums" }}>
        {pct.toFixed(0)}%
      </text>
      {label && (
        <text x={cx} y={cy + size * 0.07} textAnchor="middle" fill={TICK} fontSize={size / 12} fontWeight="600">
          {label}
        </text>
      )}
    </svg>
  );
}

/* ==========================================================================
   Heat strip — 7/30-day intensity row (attendance, occupancy)
   `cells: [{ label, value }]` with values 0..1
   ========================================================================== */
export function HeatStrip({ cells = [], tone = "green", className = "" }) {
  return (
    <div className={`flex gap-1 ${className}`}>
      {cells.map((c, i) => (
        <span
          key={c.label || i}
          className="h-7 flex-1 rounded"
          style={{
            background: chartTone(tone),
            opacity: 0.12 + Math.max(0, Math.min(1, Number(c.value) || 0)) * 0.88,
          }}
          title={`${c.label}: ${Math.round((Number(c.value) || 0) * 100)}%`}
        />
      ))}
    </div>
  );
}
