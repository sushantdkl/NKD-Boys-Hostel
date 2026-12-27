import React from "react";
import Link from "next/link";
import {
  Badge,
  Button,
  Card,
  Dot,
  EmptyState,
  IconTile,
  PageHeader,
  Progress,
  SectionTitle,
  StackBar,
  StatCard,
  Timeline,
} from "@/components/admin/ui";
import { ChartLegend, Donut, Gauge } from "@/components/admin/charts";
import { hostel } from "@/lib/hostel";
import { fmtDate, money, num, pct, today } from "@/lib/format";
import { hrefIfReady } from "@/lib/nav";
import { requirePermission } from "@/lib/server/auth";
import { db } from "@/lib/db";
import { getOccupancySummary, getPropertyMap, listRoomTypes } from "@/lib/server/rooms/queries";
import { getResidentSummary, listAdmissions } from "@/lib/server/residents/queries";

export const metadata = { title: "Dashboard" };

/* ==========================================================================
   OPERATIONS DASHBOARD

   Every figure on this page comes from the same query functions the modules
   and reports use, so the dashboard cannot disagree with the bed map about
   what is occupied.

   Where a module has not been built yet, this page says so rather than
   displaying a plausible-looking number. A dashboard that invents figures is
   worse than one that admits what it does not know — which is also why there
   is no trend line anywhere on it: nothing in the schema records history yet,
   so a sparkline here could only be decoration.

   The layout answers three questions in reading order:
     1. Is anything on fire?     — the attention strip
     2. How is the house doing?  — the four metrics
     3. Where exactly?           — occupancy by floor, bed condition, inventory
   ========================================================================== */

/* status → how the bed condition board reads it. `chart` is the donut colour;
   `tone` drives the status dot, and the two are deliberately separate because
   the dot palette is semantic while the donut needs six distinguishable arcs. */
const CONDITION_ROWS = [
  { status: "AVAILABLE", label: "Ready to let", tone: "ok", chart: "green" },
  { status: "OCCUPIED", label: "Occupied", tone: "brand", chart: "brand" },
  { status: "DIRTY", label: "Needs cleaning", tone: "info", chart: "blue" },
  { status: "BED_STRIPPED", label: "Stripped", tone: "info", chart: "teal" },
  { status: "MAINTENANCE_REQUIRED", label: "Awaiting repair", tone: "warn", chart: "amber" },
  { status: "OUT_OF_SERVICE", label: "Out of service", tone: "slate", chart: "slate" },
];

export default async function AdminDashboard() {
  await requirePermission("dashboard.view");

  const [summary, floors, roomTypes, residentSummary, recentStays, bedStatusCounts] = await Promise.all([
    getOccupancySummary(),
    getPropertyMap(),
    listRoomTypes(),
    getResidentSummary(),
    listAdmissions({ limit: 8 }),
    db.bed.groupBy({ by: ["status"], _count: true, where: { archivedAt: null } }),
  ]);

  const countByStatus = Object.fromEntries(bedStatusCounts.map((row) => [row.status, row._count]));
  const turnover = (countByStatus.DIRTY ?? 0) + (countByStatus.BED_STRIPPED ?? 0);
  const repairs = countByStatus.MAINTENANCE_REQUIRED ?? 0;
  const needsAction = turnover + repairs;

  /* Contracted monthly rent across open stays. This is what the property is
     committed to bill, taken from the stays themselves - not an estimate. */
  const openStays = await db.stay.findMany({
    where: { status: { in: ["ACTIVE", "NOTICE_PERIOD"] } },
    select: { monthlyRent: true },
  });
  const rentRoll = openStays.reduce((total, s) => total + Number(s.monthlyRent), 0);

  const floorRows = floors.map((floor) => {
    const beds = floor.rooms.flatMap((r) => r.beds);
    const sellable = beds.filter(
      (b) => b.status !== "OUT_OF_SERVICE" && b.status !== "MAINTENANCE_REQUIRED"
    ).length;
    const occupied = beds.filter((b) => b.assignments.length > 0).length;
    return {
      id: floor.id,
      level: floor.level,
      name: floor.name,
      rooms: floor.rooms.length,
      occupied,
      sellable,
      vacant: Math.max(0, sellable - occupied),
      rate: sellable > 0 ? (occupied / sellable) * 100 : 0,
    };
  });

  /* Only conditions that actually exist get an arc, so the donut never carries
     six labels for a house that is in two states. */
  const conditionSegments = CONDITION_ROWS.map((row) => ({
    label: row.label,
    value: countByStatus[row.status] ?? 0,
    tone: row.chart,
  })).filter((s) => s.value > 0);

  /* The attention strip is built from real counts only. When nothing needs a
     decision it says so rather than padding itself with green nothings. */
  const attention = [
    repairs > 0 && {
      key: "repairs",
      tone: "bad",
      icon: "fa-screwdriver-wrench",
      text: `${num(repairs)} ${repairs === 1 ? "bed" : "beds"} awaiting repair`,
      href: hrefIfReady("/admin/housekeeping?tab=maintenance"),
    },
    turnover > 0 && {
      key: "turnover",
      tone: "info",
      icon: "fa-broom",
      text: `${num(turnover)} ${turnover === 1 ? "bed" : "beds"} to turn over`,
      href: hrefIfReady("/admin/housekeeping?tab=tasks"),
    },
    residentSummary.pendingKyc > 0 && {
      key: "kyc",
      tone: "warn",
      icon: "fa-id-card",
      text: `${num(residentSummary.pendingKyc)} KYC ${residentSummary.pendingKyc === 1 ? "document" : "documents"} pending`,
      href: hrefIfReady("/admin/residents?tab=kyc"),
    },
    residentSummary.notice > 0 && {
      key: "notice",
      tone: "warn",
      icon: "fa-person-walking-luggage",
      text: `${num(residentSummary.notice)} on notice period`,
      href: hrefIfReady("/admin/residents?tab=residents"),
    },
    summary.vacantBeds > 0 && {
      key: "vacant",
      tone: "info",
      icon: "fa-door-open",
      text: `${num(summary.vacantBeds)} sellable ${summary.vacantBeds === 1 ? "bed" : "beds"} to fill`,
      href: hrefIfReady("/admin/rooms?tab=bed-map"),
    },
  ].filter(Boolean);

  return (
    <>
      {/* ---- header ----
          The dashboard is not a tabbed module, so it does not go through
          ModulePage — but it uses the same PageHeader, so its title block sits
          on exactly the same grid as every module behind it. */}
      <PageHeader
        eyebrow="Overview"
        icon="fa-gauge-high"
        title="Operations Dashboard"
        meta={
          <>
            <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
              <Dot tone="ok" pulse />
              Live
            </span>
            <span className="text-faint">·</span>
            <Fact value={num(summary.totalRooms)} label={summary.totalRooms === 1 ? "room" : "rooms"} />
            <span className="text-faint">·</span>
            <Fact value={num(summary.totalBeds)} label={summary.totalBeds === 1 ? "bed" : "beds"} />
            <span className="text-faint">·</span>
            <Fact value={num(residentSummary.active)} label="residents" />
            <span className="text-faint">·</span>
            <Fact value={num(residentSummary.guests)} label="short-stay guests" />
            <span className="text-faint">·</span>
            <span>
              {hostel.shortAddress} · {fmtDate(today(), { weekday: true })}
            </span>
          </>
        }
      >
        <Button variant="outline" icon="fa-border-all" href={hrefIfReady("/admin/rooms?tab=bed-map")}>
          Bed map
        </Button>
        <Button variant="outline" icon="fa-broom" href={hrefIfReady("/admin/housekeeping?tab=tasks")}>
          Housekeeping
        </Button>
        <Button variant="primary" icon="fa-user-plus" href={hrefIfReady("/admin/residents?tab=admissions")}>
          Admit resident
        </Button>
      </PageHeader>

      {/* ---- attention strip ---- */}
      {attention.length > 0 ? (
        <div className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {attention.map((item) => {
            const body = (
              <>
                <i className={`fas ${item.icon}`} />
                <span className="min-w-0 flex-1 truncate">{item.text}</span>
                {item.href && <i className="fas fa-arrow-right text-[0.625rem] text-faint" />}
              </>
            );
            return item.href ? (
              <Link key={item.key} href={item.href} className="adm-attn" data-tone={item.tone}>
                {body}
              </Link>
            ) : (
              <div key={item.key} className="adm-attn" data-tone={item.tone}>
                {body}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="adm-attn mb-4" data-tone="ok">
          <i className="fas fa-circle-check" />
          <span>Nothing needs a decision right now — no repairs queued, no turnovers pending, no KYC outstanding.</span>
        </div>
      )}

      {/* ---- metrics ---- */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Occupancy"
          value={pct(summary.occupancyRate, 1)}
          sub={`${num(summary.occupiedBeds)} of ${num(summary.sellableBeds)} sellable beds`}
          icon="fa-bed"
          tone="brand"
          meter={summary.occupancyRate}
          meterTone={summary.occupancyRate >= 85 ? "ok" : summary.occupancyRate >= 60 ? "brand" : "warn"}
          href={hrefIfReady("/admin/rooms?tab=bed-map")}
        />
        <StatCard
          label="Contracted rent roll"
          value={money(rentRoll, { compact: true })}
          sub={`${num(openStays.length)} open ${openStays.length === 1 ? "stay" : "stays"} per month`}
          icon="fa-money-bill-wave"
          tone="ok"
        />
        <StatCard
          label="Vacant beds"
          value={num(summary.vacantBeds)}
          sub={`${num(summary.offlineBeds)} offline · ${num(summary.sellableBeds)} sellable`}
          icon="fa-door-open"
          tone={summary.vacantBeds > 0 ? "warn" : "ok"}
          href={hrefIfReady("/admin/rooms?tab=bed-map")}
        />
        <StatCard
          label="Beds needing action"
          value={num(needsAction)}
          sub={`${num(turnover)} housekeeping · ${num(repairs)} repair`}
          icon="fa-broom"
          tone={needsAction > 0 ? "violet" : "ok"}
          href={hrefIfReady("/admin/housekeeping?tab=tasks")}
        />
      </div>

      {/* ---- occupancy + condition ---- */}
      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Card className="xl:col-span-8">
          <SectionTitle title="Occupancy by floor" subtitle="Bed-level utilisation, derived from live assignments">
            <Badge tone="brand">{pct(summary.occupancyRate, 1)} overall</Badge>
          </SectionTitle>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[190px_1fr]">
            {/* House-level read, so the floor bars have something to be a
                breakdown of rather than being the only number on the card. */}
            <div className="flex flex-col justify-center rounded-xl border border-line bg-surface-2 px-4 py-4">
              <Gauge
                value={summary.occupancyRate}
                size={140}
                label="of sellable beds"
                tone={summary.occupancyRate >= 85 ? "green" : summary.occupancyRate >= 60 ? "blue" : "amber"}
              />
              <div className="mt-3">
                <StackBar
                  segments={[
                    { label: "Occupied", value: summary.occupiedBeds, tone: "brand" },
                    { label: "Vacant", value: summary.vacantBeds, tone: "ok" },
                    { label: "Offline", value: summary.offlineBeds, tone: "slate" },
                  ]}
                  legend
                />
              </div>
            </div>

            <div>
              {floorRows.length === 0 ? (
                <EmptyState icon="fa-building" title="No floors configured" hint="Add floors and rooms to see occupancy." />
              ) : (
                <div className="space-y-1">
                  {floorRows.map((f) => (
                    <div key={f.id} className="adm-rowline">
                      <div className="mb-1.5 flex items-baseline justify-between gap-3">
                        <p className="min-w-0 truncate text-[0.8125rem] font-semibold text-ink">
                          Floor {f.level}
                          <span className="ml-2 text-xs font-normal text-muted">{f.name}</span>
                        </p>
                        <p className="tnum flex-none text-xs text-muted">
                          <span className="font-bold text-ink">{f.occupied}</span>/{f.sellable} beds ·{" "}
                          <span className={f.vacant > 0 ? "font-semibold text-warn" : ""}>{f.vacant} free</span>
                        </p>
                      </div>
                      <Progress value={f.rate} size="sm" tone={f.rate >= 90 ? "ok" : f.rate >= 70 ? "brand" : "warn"} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3 border-t border-line pt-4 sm:grid-cols-4">
            <Figure label="Residents in house" value={num(residentSummary.active)} />
            <Figure
              label="On notice"
              value={num(residentSummary.notice)}
              tone={residentSummary.notice > 0 ? "warn" : undefined}
            />
            <Figure label="Short-stay guests" value={num(residentSummary.guests)} />
            <Figure
              label="KYC pending"
              value={num(residentSummary.pendingKyc)}
              tone={residentSummary.pendingKyc > 0 ? "warn" : undefined}
            />
          </div>
        </Card>

        <Card className="xl:col-span-4">
          <SectionTitle title="Bed condition board" subtitle="Live housekeeping state" />

          {conditionSegments.length > 0 && (
            <div className="mb-4 flex flex-col items-center gap-4 sm:flex-row sm:items-center">
              <Donut
                segments={conditionSegments}
                size={132}
                thickness={15}
                centerValue={num(summary.totalBeds)}
                centerLabel="beds"
                className="flex-none"
              />
              <div className="w-full min-w-0">
                <ChartLegend segments={conditionSegments} />
              </div>
            </div>
          )}

          <div className="space-y-1.5 border-t border-line pt-3">
            {CONDITION_ROWS.map((row) => {
              const count = countByStatus[row.status] ?? 0;
              return (
                <div key={row.status} className="flex items-center justify-between gap-3 rounded-lg px-2 py-1.5">
                  <span className="flex min-w-0 items-center gap-2.5">
                    <Dot tone={row.tone} pulse={row.status === "DIRTY" && count > 0} />
                    <span className={cx("truncate text-[0.8125rem]", count > 0 ? "font-medium text-ink" : "text-muted")}>
                      {row.label}
                    </span>
                  </span>
                  <span className={cx("tnum flex-none text-sm font-bold", count > 0 ? "text-ink" : "text-faint")}>
                    {count}
                  </span>
                </div>
              );
            })}
          </div>

          <p className="mt-4 rounded-lg bg-info-soft px-3 py-2.5 text-xs leading-relaxed text-info">
            <i className="fas fa-circle-info mr-1.5" />
            Checking a resident out strips their bed and queues a turnover clean, so the map never shows a used bed as
            ready.
          </p>
        </Card>
      </div>

      {/* ---- room types ---- */}
      <Card className="mt-4">
        <SectionTitle title="Inventory by room type" subtitle="Rate plans, capacity and current utilisation">
          <Button size="sm" variant="ghost" href={hrefIfReady("/admin/rooms?tab=types")} iconRight="fa-arrow-right">
            Manage
          </Button>
        </SectionTitle>
        {roomTypes.length === 0 ? (
          <EmptyState icon="fa-layer-group" title="No room types configured" />
        ) : (
          <div className="thin-scroll -mx-4 overflow-x-auto px-4 sm:-mx-5 sm:px-5">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Room type</th>
                  <th className="text-right">Rooms</th>
                  <th className="text-right">Beds</th>
                  <th className="text-right">Monthly</th>
                  <th className="text-right">Deposit</th>
                  <th className="w-55">Utilisation</th>
                </tr>
              </thead>
              <tbody>
                {roomTypes.map((type) => (
                  <tr key={type.id}>
                    <td>
                      <span className="flex items-center gap-2.5">
                        <IconTile icon="fa-layer-group" tone="slate" size="sm" />
                        <span className="min-w-0">
                          <span className="block truncate font-semibold text-ink">{type.name}</span>
                          <span className="block text-[0.6875rem] text-muted">{type.code}</span>
                        </span>
                      </span>
                    </td>
                    <td className="tnum text-right">{type.roomCount}</td>
                    <td className="tnum text-right">{type.bedCount}</td>
                    <td className="tnum text-right font-semibold text-ink">{money(type.baseMonthlyRent)}</td>
                    <td className="tnum text-right">{money(type.securityDeposit)}</td>
                    <td>
                      <div className="min-w-35">
                        <Progress
                          value={type.utilisation}
                          size="sm"
                          tone={type.utilisation >= 90 ? "ok" : type.utilisation >= 60 ? "brand" : "warn"}
                          right={`${type.occupied}/${type.sellable}`}
                        />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* ---- recent activity ---- */}
      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card>
          <SectionTitle title="Recent admissions & checkouts" subtitle="Straight from the stay ledger">
            <Button size="sm" variant="ghost" href={hrefIfReady("/admin/residents?tab=admissions")} iconRight="fa-arrow-right">
              All stays
            </Button>
          </SectionTitle>
          {recentStays.length === 0 ? (
            <EmptyState
              icon="fa-clipboard-list"
              title="Nothing has happened yet"
              hint="Admissions and checkouts appear here as they are recorded."
            />
          ) : (
            <Timeline
              items={recentStays.map((s) => ({
                id: s.id,
                title: `${s.residentName}${s.roomNumber ? ` — room ${s.roomNumber}, bed ${s.bedLabel}` : ""}`,
                time: s.actualCheckoutDate
                  ? `Left ${fmtDate(toIso(s.actualCheckoutDate))}`
                  : `Admitted ${fmtDate(toIso(s.admissionDate))}`,
                text: s.actualCheckoutDate
                  ? s.checkedOutWithDues
                    ? "Checked out with a balance still owing"
                    : "Checked out, account settled"
                  : `${money(s.monthlyRent)} per month`,
                tone: s.actualCheckoutDate ? (s.checkedOutWithDues ? "bad" : "slate") : "ok",
              }))}
            />
          )}
        </Card>

        <Card>
          <SectionTitle title="Financial summary" subtitle="Collections, dues and ageing" />
          <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-line bg-surface-2 px-4 py-3">
              <p className="text-[0.625rem] font-bold uppercase tracking-[0.12em] text-muted">Contracted rent roll</p>
              <p className="tnum mt-1.5 text-xl font-bold leading-none text-ink">{money(rentRoll, { compact: true })}</p>
              <p className="mt-1.5 text-xs text-muted">Read from {num(openStays.length)} open stays</p>
            </div>
            <div className="rounded-xl border border-dashed border-line px-4 py-3">
              <p className="text-[0.625rem] font-bold uppercase tracking-[0.12em] text-muted">Collected this month</p>
              <p className="tnum mt-1.5 text-xl font-bold leading-none text-faint">—</p>
              <p className="mt-1.5 text-xs text-muted">Waiting on the billing module</p>
            </div>
          </div>
          <EmptyState
            icon="fa-file-invoice-dollar"
            title="Billing is not live yet"
            hint="Rather than show estimated figures, this panel stays empty until the billing module records real payments. Contracted rent roll is real: it is read from open stays."
          />
        </Card>
      </div>
    </>
  );
}

/* ---- page-local presentation -------------------------------------------- */

function Fact({ value, label }) {
  return (
    <span>
      <span className="tnum font-semibold text-ink">{value}</span> {label}
    </span>
  );
}

function Figure({ label, value, tone }) {
  return (
    <div>
      <p className="text-[0.625rem] font-bold uppercase tracking-wider text-muted">{label}</p>
      <p className={`tnum mt-1 text-lg font-bold leading-none ${tone === "warn" ? "text-warn" : "text-ink"}`}>{value}</p>
    </div>
  );
}

/* ui.jsx is a client module, so its `cx` helper cannot be CALLED from this
   server component — only its components can be rendered. One local join
   keeps the class logic here readable without reaching across that boundary. */
function cx(...parts) {
  return parts.filter(Boolean).join(" ");
}

function toIso(value) {
  if (!value) return null;
  return typeof value === "string" ? value.slice(0, 10) : new Date(value).toISOString().slice(0, 10);
}
