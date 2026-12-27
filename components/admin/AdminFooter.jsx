import React from "react";
import Link from "next/link";
import { hostel } from "@/lib/hostel";
import { FISCAL_YEAR, fmtDate, today } from "@/lib/format";
import { moduleCount, readyCount, isRouteReady } from "@/lib/nav";

export default function AdminFooter() {
  return (
    <footer className="no-print mt-auto flex flex-col gap-2 border-t border-line px-6 py-4 text-xs text-muted sm:flex-row sm:items-center sm:justify-between">
      <p>
        © 2026 <span className="font-semibold text-ink-2">{hostel.legalName}</span> · PAN {hostel.panNo} · Reg {hostel.regNo}
      </p>
      <p className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <span>
          Fiscal year <span className="font-semibold text-ink-2">{FISCAL_YEAR}</span>
        </span>
        <span className="hidden sm:inline text-faint">·</span>
        <span>
          Modules <span className="tnum font-semibold text-ink-2">{readyCount}/{moduleCount}</span>
        </span>
        <span className="hidden sm:inline text-faint">·</span>
        <span>Data as of {fmtDate(today(), { withYear: true })}</span>
        {isRouteReady("/admin/users?tab=audit") && (
          <>
            <span className="hidden sm:inline text-faint">·</span>
            <Link href="/admin/users?tab=audit" className="font-semibold text-ink-2 transition hover:text-ink">
              Audit trail
            </Link>
          </>
        )}
      </p>
    </footer>
  );
}
