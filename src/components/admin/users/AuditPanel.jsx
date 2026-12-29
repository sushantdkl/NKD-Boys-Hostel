"use client";

import { Glyph } from "@/components/admin/Glyph";
import React, { useMemo, useState } from "react";
import {
  Badge,
  Button,
  Card,
  DataTable,
  DetailList,
  Drawer,
  EmptyState,
  KpiRow,
  MiniStat,
  Select,
  Toolbar,
} from "@/components/admin/ui";

/* The audit trail.

   Append-only: a database trigger rejects UPDATE and DELETE on this table, so
   nothing here can be tidied up after the fact — including by whoever is
   reading it. Money, occupancy, identity and configuration all land here. */

const TONE = {
  LOGIN: "slate",
  LOGIN_FAILED: "bad",
  LOGOUT: "slate",
  CREATE: "ok",
  UPDATE: "info",
  DELETE: "bad",
  ARCHIVE: "warn",
  RESTORE: "info",
  PAYMENT: "ok",
  REFUND: "warn",
  ROOM_ASSIGNMENT: "violet",
  BED_RELEASE: "violet",
  ADMISSION: "ok",
  CHECKOUT: "warn",
  ROLE_CHANGE: "bad",
  PERMISSION_CHANGE: "bad",
  SETTINGS_CHANGE: "warn",
  PASSWORD_RESET: "bad",
  SESSION_REVOKE: "bad",
  EXPORT: "slate",
  INVOICE_ISSUE: "info",
  INVOICE_VOID: "warn",
};

/* Actions that change who can do what, or move money, deserve to be findable
   on their own. */
const SENSITIVE = [
  "ROLE_CHANGE",
  "PERMISSION_CHANGE",
  "PASSWORD_RESET",
  "SESSION_REVOKE",
  "SETTINGS_CHANGE",
  "REFUND",
  "INVOICE_VOID",
  "LOGIN_FAILED",
];

const label = (value) => String(value ?? "").toLowerCase().replace(/_/g, " ");

export default function AuditPanel({ entries }) {
  const [filter, setFilter] = useState("all");
  const [viewing, setViewing] = useState(null);

  const rows = useMemo(() => {
    if (filter === "all") return entries;
    if (filter === "sensitive") return entries.filter((e) => SENSITIVE.includes(e.action));
    return entries.filter((e) => e.action === filter);
  }, [entries, filter]);

  const actions = useMemo(() => [...new Set(entries.map((e) => e.action))].sort(), [entries]);
  const failedLogins = entries.filter((e) => e.action === "LOGIN_FAILED").length;
  const sensitiveCount = entries.filter((e) => SENSITIVE.includes(e.action)).length;

  const columns = [
    {
      key: "createdAt",
      label: "When",
      sortValue: (row) => new Date(row.createdAt).getTime(),
      render: (row) => (
        <span className="text-xs text-muted">
          {new Date(row.createdAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}
        </span>
      ),
    },
    {
      key: "userName",
      label: "Who",
      render: (row) => (
        <div>
          <span className="text-xs font-semibold text-ink">{row.userName}</span>
          <span className="tnum block text-caption text-faint">{row.ipAddress ?? "—"}</span>
        </div>
      ),
    },
    {
      key: "action",
      label: "Action",
      render: (row) => <Badge tone={TONE[row.action] ?? "slate"}>{label(row.action)}</Badge>,
    },
    {
      key: "summary",
      label: "What happened",
      render: (row) => (
        <div>
          <span className="block max-w-[420px] truncate text-xs text-ink">{row.summary}</span>
          {row.entity && <span className="block text-caption text-faint">{row.entity}</span>}
        </div>
      ),
    },
    {
      key: "detail",
      label: "",
      render: (row) =>
        row.changes || row.metadata ? (
          <div className="flex justify-end">
            <Button size="sm" variant="ghost" onClick={() => setViewing(row)}>
              Detail
            </Button>
          </div>
        ) : null,
    },
  ];

  return (
    <>
      <KpiRow cols={3}>
        <MiniStat label="Entries shown" value={entries.length} tone="slate" icon="glyph-ListChecks" />
        <MiniStat
          label="Security-sensitive"
          value={sensitiveCount}
          tone={sensitiveCount ? "warn" : "ok"}
          icon="glyph-ShieldCheck"
        />
        <MiniStat label="Failed sign-ins" value={failedLogins} tone={failedLogins ? "bad" : "ok"} icon="glyph-UserLock" />
      </KpiRow>

      <Card padded={false} className="mt-4">
        <DataTable
          title="Audit trail"
          rows={rows}
          columns={columns}
          searchable
          searchKeys={["summary", "userName", "userEmail", "entity", "action"]}
          searchPlaceholder="Summary, person or record…"
          exportable
          pageSize={25}
          initialSort={{ key: "createdAt", dir: "desc" }}
          empty={<EmptyState icon="glyph-ListChecks" title="Nothing recorded yet" hint="Actions appear here as work happens." />}
          actions={
            <Toolbar>
              <Select aria-label="Filter audit actions"
                value={filter}
                onChange={setFilter}
                className="max-w-[220px]"
                options={[
                  { value: "all", label: "Everything" },
                  { value: "sensitive", label: "Security-sensitive only" },
                  ...actions.map((a) => ({ value: a, label: label(a) })),
                ]}
              />
            </Toolbar>
          }
        />
      </Card>

      <p className="mt-3 flex items-start gap-2 rounded-lg bg-surface-2 px-3 py-2.5 text-xs leading-relaxed text-muted">
        <Glyph className="glyph-Lock mt-0.5 text-brand" />
        This table is append-only at the database level — a trigger rejects updates and deletes. Nobody can edit their
        own trail, including from this screen.
      </p>

      <Drawer
        open={Boolean(viewing)}
        onClose={() => setViewing(null)}
        title={viewing ? label(viewing.action) : ""}
        subtitle={viewing?.summary}
        width="max-w-lg"
      >
        {viewing && (
          <>
            <DetailList
              items={[
                { label: "Who", value: viewing.userName },
                { label: "Email", value: viewing.userEmail ?? "—" },
                { label: "When", value: new Date(viewing.createdAt).toLocaleString("en-GB") },
                { label: "Address", value: viewing.ipAddress ?? "—" },
                { label: "Record", value: viewing.entity ?? "—" },
                { label: "Record id", value: viewing.entityId ?? "—" },
              ]}
            />

            {viewing.changes && (
              <div className="mt-5">
                <p className="mb-2 text-xs font-semibold tracking-normal text-muted">What changed</p>
                <div className="overflow-hidden rounded-lg border border-line">
                  <table className="w-full text-xs">
                    <tbody>
                      {Object.entries(viewing.changes).map(([field, change]) => (
                        <tr key={field} className="border-b border-line last:border-0">
                          <td className="px-3 py-2 font-medium text-ink">{field}</td>
                          <td className="px-3 py-2 text-bad line-through">{String(change.from ?? "—")}</td>
                          <td className="px-3 py-2 text-ok">{String(change.to ?? "—")}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {viewing.metadata && (
              <div className="mt-5">
                <p className="mb-2 text-xs font-semibold tracking-normal text-muted">Extra detail</p>
                <pre className="thin-scroll overflow-x-auto rounded-lg border border-line bg-surface-2 p-3 text-caption leading-relaxed text-ink-2">
                  {JSON.stringify(viewing.metadata, null, 2)}
                </pre>
              </div>
            )}
          </>
        )}
      </Drawer>
    </>
  );
}
