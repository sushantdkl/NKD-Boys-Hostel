"use client";

import dynamic from "next/dynamic";
import type { ReactNode } from "react";

export type Point = { label: string; value: number; tone?: string; capacity?: number };
export type PlotProps = {
  data: Point[];
  kind: "bars" | "ring" | "trend";
  money?: boolean;
  size?: number;
  thickness?: number;
  title: string;
};
const Plot = dynamic<PlotProps>(() => import("./core/Plot"), {
  ssr: false,
  loading: () => (
    <div className="grid h-40 place-items-center rounded-lg bg-surface-2 text-muted" role="status">
      Loading chart…
    </div>
  ),
});

const tones: Record<string, string> = {
  green: "secondary",
  blue: "cool",
  amber: "warm",
  red: "alert",
  slate: "neutral",
  teal: "info",
};
export function color(tone = "") {
  return tone === "teal" ? "var(--info)" : `var(--plot-${tones[tone] ?? "primary"})`;
}
export function formatValue(value: number, money = false) {
  return money
    ? "NPR " + value.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : value.toLocaleString("en-IN");
}

function EmptyChart() {
  return (
    <p role="status" className="py-6 text-center text-muted">
      No recorded values for this period.
    </p>
  );
}

export function Donut({
  segments,
  size = 156,
  thickness = 18,
  centerValue,
  centerLabel,
  money,
  title = "Distribution",
}: {
  segments: Point[];
  size?: number;
  thickness?: number;
  centerValue?: ReactNode;
  centerLabel?: string;
  money?: boolean;
  title?: string;
}) {
  if (!segments.some((item) => item.value > 0)) return <EmptyChart />;
  return (
    <div className="relative mx-auto max-w-full" style={{ width: size }}>
      <Plot data={segments} kind="ring" size={size} thickness={thickness} money={money} title={title} />
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <strong className="text-section font-semibold">{centerValue}</strong>
        <span className="text-caption text-muted">{centerLabel}</span>
      </div>
    </div>
  );
}

export function ChartLegend({ segments, format }: { segments: Point[]; format?: (n: number) => ReactNode }) {
  return (
    <ul className="min-w-0 flex-1 space-y-2 text-caption">
      {segments.map((item) => (
        <li key={item.label} className="flex items-center gap-2">
          <span className="size-2.5 shrink-0 rounded-sm" style={{ background: color(item.tone) }} />
          <span className="text-muted">{item.label}</span>
          <strong className="ml-auto font-semibold">
            {format ? format(item.value) : formatValue(item.value)}
          </strong>
        </li>
      ))}
    </ul>
  );
}

export function HBarChart({
  bars,
  money,
  title = "Breakdown",
}: {
  bars: Point[];
  money?: boolean;
  title?: string;
}) {
  if (!bars.length) return <EmptyChart />;
  return <Plot kind="bars" data={bars} money={money} title={title} />;
}
export function Trend({ data, money, title }: Omit<PlotProps, "kind">) {
  if (!data.length) return <EmptyChart />;
  return <Plot kind="trend" data={data} money={money} title={title} />;
}
