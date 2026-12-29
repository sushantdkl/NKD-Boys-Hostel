"use client";

import { Glyph } from "@/components/admin/Glyph";
import React, { useState, useTransition } from "react";
import {
  Avatar,
  Badge,
  Button,
  Card,
  DataTable,
  DetailList,
  Drawer,
  EmptyState,
  KpiRow,
  MiniStat,
  Money,
  SectionTitle,
  Timeline,
  Toast,
  Toolbar,
  useToast,
} from "@/components/admin/ui";
import { fmtDate, money } from "@/lib/format";
import dynamic from "next/dynamic";
import { residentDetailAction } from "@/server/actions/residents";
import { useRouter } from "next/navigation";

const AdmissionWizard = dynamic(() => import("./AdmissionWizard"), {
  loading: () => <p role="status" className="p-3 text-muted">Opening admission form…</p>,
});

const STATUS_TONE = {
  ACTIVE: "ok",
  NOTICE_PERIOD: "warn",
  CHECKED_OUT: "slate",
  PROSPECT: "info",
  BLACKLISTED: "bad",
};

const STATUS_LABEL = {
  ACTIVE: "In house",
  NOTICE_PERIOD: "On notice",
  CHECKED_OUT: "Checked out",
  PROSPECT: "Prospect",
  BLACKLISTED: "Blacklisted",
};

export default function ResidentsPanel({ residents, summary, beds, mealPlans, hostels, kind, canAdmit, billing }) {
  const router = useRouter();
  const [wizardOpen, setWizardOpen] = useState(false);
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(false);
  const [, startTransition] = useTransition();
  const [toast, pushToast] = useToast();

  const isGuests = kind === "SHORT_STAY_GUEST";

  async function openResident(residentId) {
    setLoading(true);
    setDetail({ loading: true });
    const result = await residentDetailAction(residentId);
    setLoading(false);
    if (result.ok) setDetail(result.data);
    else {
      setDetail(null);
      pushToast({ tone: "bad", message: result.error.message });
    }
  }

  const columns = [
    {
      key: "fullName",
      label: "Resident",
      render: (row) => (
        <div className="flex items-center gap-2.5">
          <Avatar name={row.fullName} size="sm" tone={row.status === "ACTIVE" ? "brand" : "dark"} />
          <div className="min-w-0">
            <span className="block truncate font-semibold text-ink">{row.fullName}</span>
            <span className="block truncate text-xs text-muted">
              {row.code} · {row.phone}
            </span>
          </div>
        </div>
      ),
    },
    {
      key: "roomNumber",
      label: "Bed",
      render: (row) =>
        row.roomNumber ? (
          <span className="tnum text-xs">
            Room {row.roomNumber} · {row.bedLabel}
          </span>
        ) : (
          <span className="text-xs text-faint">—</span>
        ),
    },
    {
      key: "status",
      label: "Status",
      render: (row) => <Badge tone={STATUS_TONE[row.status]}>{STATUS_LABEL[row.status]}</Badge>,
    },
    {
      key: "admissionDate",
      label: "Admitted",
      sortValue: (row) => (row.admissionDate ? new Date(row.admissionDate).getTime() : 0),
      render: (row) => (
        <span className="text-xs">{row.admissionDate ? fmtDate(toIso(row.admissionDate)) : "—"}</span>
      ),
    },
    {
      key: "monthlyRent",
      label: "Rent",
      sortValue: (row) => Number(row.monthlyRent ?? 0),
      render: (row) => <span className="tnum text-xs">{row.monthlyRent ? money(row.monthlyRent) : "—"}</span>,
    },
    {
      key: "outstanding",
      label: "Balance",
      sortValue: (row) => Number(row.outstanding),
      render: (row) =>
        Number(row.outstanding) > 0 ? (
          <Money value={Number(row.outstanding)} tone="bad" exact />
        ) : (
          <span className="text-xs text-muted">Settled</span>
        ),
    },
  ];

  return (
    <>
      <KpiRow cols={4}>
        <MiniStat label="In house" value={summary.active} tone="ok" icon="glyph-UserCheck" />
        <MiniStat label="On notice" value={summary.notice} tone="warn" icon="glyph-UserRoundClock" />
        <MiniStat label="Short-stay guests" value={summary.guests} tone="info" icon="glyph-Luggage" />
        <MiniStat label="KYC pending" value={summary.pendingKyc} tone="slate" icon="glyph-IdCard" />
      </KpiRow>

      <Card padded={false} className="mt-4">
        <DataTable
          title={isGuests ? "Short-stay guests" : "Residents"}
          rows={residents}
          columns={billing ? columns : columns.filter(column => !["monthlyRent", "outstanding"].includes(column.key))}
          searchable
          searchKeys={["fullName", "code", "phone", "roomNumber", "institutionName"]}
          searchPlaceholder="Name, code, phone, room or college…"
          showPageSize
          pageSize={15}
          onRowClick={(row) => openResident(row.id)}
          empty={
            <EmptyState
              icon={isGuests ? "glyph-Luggage" : "glyph-Users"}
              title={isGuests ? "No short-stay guests" : "No residents yet"}
              hint={
                isGuests
                  ? "Guests admitted as short-stay appear here."
                  : "Admit the first resident to allocate a bed and raise their opening invoice."
              }
            >
              {canAdmit && (
                <Button icon="glyph-UserPlus" onClick={() => setWizardOpen(true)}>
                  Admit a resident
                </Button>
              )}
            </EmptyState>
          }
          actions={
            <Toolbar>
              {canAdmit && (
                <Button size="sm" icon="glyph-UserPlus" onClick={() => setWizardOpen(true)}>
                  Admit
                </Button>
              )}
            </Toolbar>
          }
        />
      </Card>

      {wizardOpen && <AdmissionWizard
        open={wizardOpen}
        onClose={() => setWizardOpen(false)}
        beds={beds}
        mealPlans={mealPlans}
        hostels={hostels}
        onAdmitted={() => startTransition(() => router.refresh())}
      />}

      <ResidentDrawer detail={detail} loading={loading} onClose={() => setDetail(null)} />

      <Toast toast={toast} />
    </>
  );
}

function ResidentDrawer({ detail, loading, onClose }) {
  const open = Boolean(detail);
  const ready = detail && !detail.loading;

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={ready ? detail.fullName : "Resident"}
      subtitle={ready ? `${detail.code} · ${detail.phone}` : undefined}
      width="max-w-2xl"
    >
      {(loading || detail?.loading) && (
        <p className="py-8 text-center text-sm text-muted">
          <Glyph className="glyph-LoaderCircle animate-spin mr-2" />
          Loading record…
        </p>
      )}

      {ready && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={STATUS_TONE[detail.status]}>{STATUS_LABEL[detail.status]}</Badge>
            {detail.roomNumber && (
              <Badge tone="slate">
                Room {detail.roomNumber} · Bed {detail.bedLabel}
              </Badge>
            )}
            {Number(detail.outstanding) > 0 && <Badge tone="bad">{money(detail.outstanding)} owing</Badge>}
          </div>

          <section>
            <SectionTitle title="Personal" />
            <DetailList
              cols={2}
              items={[
                { label: "Mobile", value: detail.phone },
                { label: "Email", value: detail.email || "—" },
                { label: "Blood group", value: detail.bloodGroup || "—" },
                { label: "Date of birth", value: detail.dateOfBirth ? fmtDate(toIso(detail.dateOfBirth)) : "—" },
                { label: "Institution", value: detail.institutionName || "—" },
                { label: "Course", value: detail.institutionCourse || "—" },
                {
                  label: "Emergency contact",
                  value: detail.emergencyContactName
                    ? `${detail.emergencyContactName} (${detail.emergencyContactRelation || "—"}) ${detail.emergencyContactPhone || ""}`
                    : "—",
                },
              ]}
            />
          </section>

          {detail.guardians.length > 0 && (
            <section>
              <SectionTitle title="Guardian" />
              {detail.guardians.map((g) => (
                <div key={g.id} className="rounded-xl border border-line bg-surface-2 p-3.5">
                  <p className="text-body font-bold text-ink">
                    {g.fullName} {g.isPrimary && <Badge tone="brand">Primary</Badge>}
                  </p>
                  <DetailList
                    cols={2}
                    items={[
                      { label: "Relationship", value: g.relation },
                      { label: "Mobile", value: g.phone },
                      { label: "Occupation", value: g.occupation || "—" },
                      {
                        label: "Identification",
                        value: g.identificationNumber
                          ? `${(g.identificationType || "").toLowerCase().replace(/_/g, " ")} ${g.identificationNumber}`
                          : "—",
                      },
                    ]}
                  />
                </div>
              ))}
            </section>
          )}

          {detail.addresses.length > 0 && (
            <section>
              <SectionTitle title="Addresses" />
              <div className="grid gap-3 sm:grid-cols-2">
                {detail.addresses.map((a) => (
                  <div key={a.id} className="rounded-lg border border-line p-3">
                    <p className="text-caption font-medium text-muted">
                      {a.kind.toLowerCase()}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-ink-2">
                      {[a.tole, a.municipality, a.ward && `Ward ${a.ward}`, a.district, a.province, a.country]
                        .filter(Boolean)
                        .join(", ")}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section>
            <SectionTitle title="Stay history" subtitle="Preserved in full, including past placements" />
            {detail.stays.length === 0 ? (
              <EmptyState icon="glyph-History" title="No stays recorded" />
            ) : (
              <div className="space-y-3">
                {detail.stays.map((s) => (
                  <div key={s.id} className="rounded-xl border border-line p-3.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-body font-bold text-ink">{s.code}</span>
                      <Badge tone={s.status === "COMPLETED" ? "slate" : "ok"}>{s.status.toLowerCase().replace(/_/g, " ")}</Badge>
                      {s.checkedOutWithDues && <Badge tone="bad">Left with dues</Badge>}
                    </div>
                    <DetailList
                      cols={2}
                      items={[
                        { label: "Admitted", value: fmtDate(toIso(s.admissionDate)) },
                        {
                          label: "Checked out",
                          value: s.actualCheckoutDate ? fmtDate(toIso(s.actualCheckoutDate)) : "Still in house",
                        },
                        ...(s.monthlyRent == null ? [] : [
                          { label: "Rent", value: money(s.monthlyRent) },
                          { label: "Deposit", value: money(s.securityDeposit) },
                        ]),
                      ]}
                    />
                    {s.checkoutRemarks && (
                      <p className="mt-2 rounded-lg bg-surface-2 px-3 py-2 text-xs italic leading-relaxed text-muted">
                        {s.checkoutRemarks}
                      </p>
                    )}
                    {s.placements.length > 0 && (
                      <div className="mt-3 border-t border-line pt-3">
                        <p className="mb-2 text-caption font-medium text-muted">Beds slept in</p>
                        <Timeline
                          items={s.placements.map((p) => ({
                            title: `Room ${p.roomNumber} · Bed ${p.bedLabel}`,
                            time: `${fmtDate(toIso(p.assignedFrom))} – ${p.releasedAt ? fmtDate(toIso(p.releasedAt)) : "present"}`,
                            text: p.releaseReason || undefined,
                            tone: p.status === "ACTIVE" ? "ok" : "slate",
                          }))}
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {detail.invoices.length > 0 && (
            <section>
              <SectionTitle title="Invoices" />
              <ul className="divide-y divide-line rounded-xl border border-line">
                {detail.invoices.map((inv) => (
                  <li key={inv.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                    <span className="min-w-0">
                      <span className="block truncate text-body font-semibold text-ink">{inv.number}</span>
                      <span className="block text-xs text-muted">
                        Issued {fmtDate(toIso(inv.issueDate))} · due {fmtDate(toIso(inv.dueDate))}
                      </span>
                    </span>
                    <span className="flex-none text-right">
                      <span className="tnum block text-body font-semibold text-ink">{money(inv.grandTotal)}</span>
                      <Badge tone={Number(inv.balance) > 0 ? "bad" : "ok"}>
                        {Number(inv.balance) > 0 ? `${money(inv.balance)} due` : "Paid"}
                      </Badge>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {detail.documents.length > 0 && (
            <section>
              <SectionTitle title="Documents" />
              <ul className="divide-y divide-line rounded-xl border border-line">
                {detail.documents.map((d) => (
                  <li key={d.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                    <span className="min-w-0">
                      <span className="block truncate text-body text-ink">
                        {d.kind.toLowerCase().replace(/_/g, " ")}
                      </span>
                      <span className="block truncate text-xs text-muted">{d.fileName}</span>
                    </span>
                    <Badge
                      tone={
                        d.verificationStatus === "VERIFIED" ? "ok" : d.verificationStatus === "REJECTED" ? "bad" : "warn"
                      }
                    >
                      {d.verificationStatus.toLowerCase()}
                    </Badge>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </Drawer>
  );
}

function toIso(value) {
  if (!value) return null;
  return typeof value === "string" ? value.slice(0, 10) : new Date(value).toISOString().slice(0, 10);
}
