import type { ReactNode } from "react";
import Link from "next/link";
import { Glyph } from "../Glyph";

const toneClasses = {
  brand: "bg-brand-soft text-brand",
  ok: "bg-ok-soft text-ok",
  warn: "bg-warn-soft text-warn",
  bad: "bg-bad-soft text-bad",
  info: "bg-info-soft text-info",
  violet: "bg-violet-soft text-violet",
  accent: "bg-accent-soft text-accent",
  slate: "bg-surface-2 text-muted",
};

type Tone = keyof typeof toneClasses;
type Metric = { label: ReactNode; value: ReactNode; sub?: ReactNode; icon?: string; tone?: Tone; href?: string };

export function StatCard({ label, value, sub, href, icon, tone, compact }: Metric & { compact?: boolean }) {
  const emphasis = tone === "bad" ? "text-bad" : tone === "warn" ? "text-warn" : "text-ink";
  const body = (
    <>
      <div className="flex items-center gap-2 font-medium text-muted">
        {icon && <Glyph className={icon} />}
        <span>{label}</span>
      </div>
      <div className={`my-1 font-semibold tracking-tight ${compact ? "text-lg" : "text-xl"} ${emphasis}`}>
        {value}
      </div>
      {sub != null && <div className="text-caption text-muted">{sub}</div>}
    </>
  );
  const classes = compact ? "adm-metric !px-3.5 !py-3" : "adm-metric";
  return href ? (
    <Link className={classes} href={href}>
      {body}
    </Link>
  ) : (
    <div className={classes}>{body}</div>
  );
}

export function MiniStat(props: Metric) {
  return <StatCard compact {...props} />;
}

const grid = {
  1: "grid-cols-1",
  2: "grid-cols-2",
  3: "grid-cols-2 md:grid-cols-3",
  4: "grid-cols-2 xl:grid-cols-4",
  5: "grid-cols-2 md:grid-cols-3 xl:grid-cols-5",
  6: "grid-cols-2 md:grid-cols-3 xl:grid-cols-6",
};
export function KpiRow({ children, cols = 4 }: { children: ReactNode; cols?: keyof typeof grid }) {
  return <div className={`dashboard-kpis grid gap-3 ${grid[cols] || grid[4]}`}>{children}</div>;
}

export function Badge({
  children,
  tone = "slate",
  icon,
  className = "",
}: {
  children: ReactNode;
  tone?: Tone;
  icon?: string;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-0.5 text-caption font-medium ${toneClasses[tone] || toneClasses.slate} ${className}`}
    >
      {icon && <Glyph className={icon} />}
      {children}
    </span>
  );
}
