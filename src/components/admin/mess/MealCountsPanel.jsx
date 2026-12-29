"use client";

import { Glyph } from "@/components/admin/Glyph";
import React, { useState, useTransition } from "react";
import { Badge, Card, EmptyState, KpiRow, MiniStat, SectionTitle, Chip } from "@/components/admin/ui";
import { HBarChart } from "@/components/admin/charts";
import { fmtDate, money } from "@/lib/format";
import { mealCountsAction } from "@/server/actions/mess";

/* What the kitchen actually needs: how many plates for each sitting, and why
   that number is what it is. */

const MEAL_LABEL = { BREAKFAST: "Breakfast", LUNCH: "Lunch", SNACKS: "Snacks", DINNER: "Dinner" };
const MEAL_ICON = { BREAKFAST: "glyph-Coffee", LUNCH: "glyph-Soup", SNACKS: "glyph-Cookie", DINNER: "glyph-Utensils" };

export default function MealCountsPanel({ counts, summary }) {
  const [date, setDate] = useState(() => toIso(counts.date));
  const [data, setData] = useState(counts);
  const [pending, startTransition] = useTransition();

  function changeDate(next) {
    setDate(next);
    startTransition(async () => {
      const result = await mealCountsAction(next);
      if (result.ok) setData(result.data);
    });
  }

  const totalExpected = data.counts.reduce((t, c) => t + c.expected, 0);

  return (
    <>
      <KpiRow cols={4}>
        <MiniStat label="Subscribers" value={data.totalSubscribers} tone="ok" icon="glyph-Users" />
        <MiniStat label="Plates expected" value={totalExpected} tone="brand" icon="glyph-Utensils" />
        <MiniStat label="Away on leave" value={data.awayToday} tone={data.awayToday ? "warn" : "slate"} icon="glyph-Briefcase" />
        <MiniStat label="Mess revenue" value={money(summary.monthlyRevenue, { compact: true })} tone="ok" icon="glyph-Banknote" />
      </KpiRow>

      <Card className="mt-4">
        <SectionTitle title="Meal counts" subtitle="Derived from live subscriptions, opt-outs and leave">
          <input
            type="date" aria-label="Meal count date"
            value={date}
            onChange={(e) => changeDate(e.target.value)}
            className="h-8 rounded-lg border border-line bg-surface px-2.5 text-xs text-ink outline-none focus:border-brand"
          />
        </SectionTitle>

        {pending && (
          <p className="mb-3 text-xs text-muted">
            <Glyph className="glyph-LoaderCircle animate-spin mr-1.5" />
            Recounting…
          </p>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {data.counts.map((meal) => (
            <div key={meal.mealType} className="rounded-xl border border-line bg-surface p-4">
              <p className="flex items-center gap-2 text-body font-semibold text-ink">
                <Glyph className={`${MEAL_ICON[meal.mealType]} text-xs text-faint`} />
                {MEAL_LABEL[meal.mealType]}
              </p>

              <p className="tnum mt-3 text-2xl font-bold text-ink">{meal.expected}</p>
              <p className="text-xs text-muted">plates expected</p>

              <div className="mt-3 space-y-1 border-t border-line pt-3 text-xs">
                <Row label="Subscribed" value={meal.subscribed} />
                {meal.onLeave > 0 && <Row label="Away on leave" value={`− ${meal.onLeave}`} tone="warn" />}
                {meal.served != null && (
                  <>
                    <Row label="Actually served" value={meal.served} tone="ok" />
                    <Row
                      label="Variance"
                      value={meal.variance > 0 ? `+${meal.variance}` : meal.variance}
                      tone={meal.variance === 0 ? undefined : meal.variance > 0 ? "warn" : "info"}
                    />
                  </>
                )}
              </div>

              {meal.menuItems.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1 border-t border-line pt-3">
                  {meal.menuItems.slice(0, 4).map((item) => (
                    <Chip key={item}>{item}</Chip>
                  ))}
                </div>
              )}
              {meal.menuItems.length === 0 && (
                <p className="mt-3 border-t border-line pt-3 text-caption text-faint">No menu planned</p>
              )}
            </div>
          ))}
        </div>
      </Card>

      <Card className="mt-4">
        <SectionTitle title="Plates by sitting" subtitle={fmtDate(date)} />
        {totalExpected === 0 ? (
          <EmptyState
            icon="glyph-Utensils"
            title="Nobody is subscribed for this day"
            hint="Meal counts come from active subscriptions. Put residents on a plan under Kitchen Orders."
          />
        ) : (
          <HBarChart
            bars={data.counts.map((c) => ({
              label: MEAL_LABEL[c.mealType],
              value: c.expected,
              tone: c.mealType === "DINNER" ? "purple" : c.mealType === "LUNCH" ? "amber" : "blue",
            }))}
          />
        )}
      </Card>

      <p className="mt-3 flex items-start gap-2 rounded-lg bg-surface-2 px-3 py-2.5 text-xs leading-relaxed text-muted">
        <Glyph className="glyph-Info mt-0.5 text-brand" />
        A resident on approved leave is subtracted automatically — the kitchen should not cook for somebody who is in
        Pokhara. Opting out of a single sitting removes them from that one only.
      </p>
    </>
  );
}

function Row({ label, value, tone }) {
  const toneClass = tone === "ok" ? "text-ok" : tone === "warn" ? "text-warn" : tone === "info" ? "text-info" : "text-ink";
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-muted">{label}</span>
      <span className={`tnum font-semibold ${toneClass}`}>{value}</span>
    </div>
  );
}

function toIso(value) {
  if (!value) return new Date().toISOString().slice(0, 10);
  return typeof value === "string" ? value.slice(0, 10) : new Date(value).toISOString().slice(0, 10);
}
