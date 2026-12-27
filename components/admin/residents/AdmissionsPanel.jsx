"use client";

import React from "react";
import { Badge, Card, DataTable, EmptyState, Money } from "@/components/admin/ui";
import { fmtDate, money } from "@/lib/format";

/* The admission and checkout ledger. Every stay ever opened, whether it is
   still running or long closed. */

const STATUS_TONE = {
  PENDING: "info",
  ACTIVE: "ok",
  NOTICE_PERIOD: "warn",
  COMPLETED: "slate",
  CANCELLED: "bad",
};

export default function AdmissionsPanel({ admissions }) {
  const columns = [
    {
      key: "code",
      label: "Stay",
      render: (row) => (
        <div>
          <span className="block font-semibold text-ink">{row.code}</span>
          <span className="block text-xs text-muted">{row.residentCode}</span>
        </div>
      ),
    },
    {
      key: "residentName",
      label: "Resident",
      render: (row) => (
        <div>
          <span className="block font-semibold text-ink">{row.residentName}</span>
          <span className="block text-xs text-muted">{row.residentPhone}</span>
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
      key: "admissionDate",
      label: "Admitted",
      sortValue: (row) => new Date(row.admissionDate).getTime(),
      render: (row) => (
        <div>
          <span className="block text-xs">{fmtDate(toIso(row.admissionDate))}</span>
          {row.admittedBy && <span className="block text-[0.6875rem] text-faint">by {row.admittedBy}</span>}
        </div>
      ),
    },
    {
      key: "actualCheckoutDate",
      label: "Checked out",
      sortValue: (row) => (row.actualCheckoutDate ? new Date(row.actualCheckoutDate).getTime() : 0),
      render: (row) =>
        row.actualCheckoutDate ? (
          <div>
            <span className="block text-xs">{fmtDate(toIso(row.actualCheckoutDate))}</span>
            {row.checkedOutBy && <span className="block text-[0.6875rem] text-faint">by {row.checkedOutBy}</span>}
          </div>
        ) : (
          <span className="text-xs text-faint">—</span>
        ),
    },
    {
      key: "monthlyRent",
      label: "Rent",
      sortValue: (row) => Number(row.monthlyRent),
      render: (row) => <span className="tnum text-xs">{money(row.monthlyRent)}</span>,
    },
    {
      key: "status",
      label: "Status",
      render: (row) => (
        <div className="flex flex-wrap gap-1">
          <Badge tone={STATUS_TONE[row.status]}>{row.status.toLowerCase().replace(/_/g, " ")}</Badge>
          {row.checkedOutWithDues && <Badge tone="bad">Left with dues</Badge>}
        </div>
      ),
    },
  ];

  return (
    <Card padded={false}>
      <DataTable
        title="Admissions & checkouts"
        rows={admissions}
        columns={columns}
        searchable
        searchKeys={["code", "residentName", "residentCode", "roomNumber"]}
        searchPlaceholder="Stay code, resident or room…"
        exportable
        showPageSize
        pageSize={20}
        initialSort={{ key: "admissionDate", dir: "desc" }}
        empty={
          <EmptyState
            icon="fa-clipboard-list"
            title="No admissions recorded"
            hint="Every admission and checkout is logged here, permanently, including who carried it out."
          />
        }
      />
    </Card>
  );
}

function toIso(value) {
  if (!value) return null;
  return typeof value === "string" ? value.slice(0, 10) : new Date(value).toISOString().slice(0, 10);
}
