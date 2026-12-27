"use client";

/* ==========================================================================
   CONSOLE HEADER STRIP
   Thin sticky bar above the content area: mobile nav trigger, breadcrumb,
   global jump-to search, emergency action, notifications, theme switch and
   the signed-in user menu.
   ========================================================================== */

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { findNavItem, navIndex, navChildren, isRouteReady } from "@/lib/nav";
import { useViewer } from "@/components/admin/ViewerContext";
import SignOutButton from "@/components/admin/SignOutButton";
import { ThemeToggle } from "@/components/ThemeProvider";
import { Avatar, Badge, Button, ConfirmDialog, Modal } from "@/components/admin/ui";
import { fmtTime, today, fmtDate } from "@/lib/format";
import { hostel } from "@/lib/hostel";

/* Header alert counts. Static so the strip renders identically on server and
   client — the live figures live on their own module pages. */
const ALERTS = [
  { id: "a1", icon: "fa-file-invoice-dollar", tone: "bad", title: "6 invoices past due", text: "NPR 1.42L outstanding across 6 residents", href: "/admin/billing?tab=pending" },
  { id: "a2", icon: "fa-screwdriver-wrench", tone: "warn", title: "3 maintenance tickets open", text: "Two are marked high priority", href: "/admin/housekeeping?tab=maintenance" },
  { id: "a3", icon: "fa-id-card", tone: "info", title: "4 KYC documents pending", text: "Citizenship copies awaiting verification", href: "/admin/residents?tab=kyc" },
  { id: "a4", icon: "fa-boxes-stacked", tone: "warn", title: "5 stock items below reorder level", text: "Kitchen and housekeeping consumables", href: "/admin/inventory?tab=stock" },
];

export default function AdminTopbar({ onOpenNav, onToggleRail }) {
  const viewer = useViewer();
  const pathname = usePathname() || "/admin";
  const current = findNavItem(pathname);

  const [jumpOpen, setJumpOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [emergencyOpen, setEmergencyOpen] = useState(false);
  const [emergencyArmed, setEmergencyArmed] = useState(false);
  const popRef = useRef(null);

  /* ⌘K / Ctrl-K opens the jump palette. */
  useEffect(() => {
    function onKey(e) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setJumpOpen(true);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  /* Click-away for the two popovers. */
  useEffect(() => {
    if (!alertsOpen && !menuOpen) return undefined;
    function onDown(e) {
      if (popRef.current && !popRef.current.contains(e.target)) {
        setAlertsOpen(false);
        setMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [alertsOpen, menuOpen]);

  /* Only routes that exist are jump targets — the palette must never navigate
     to an unbuilt module. */
  const targets = useMemo(
    () =>
      [
        ...navIndex.map((n) => ({ key: n.href, label: n.name, sub: "Module", href: n.href, icon: n.icon })),
        ...navChildren.map((c) => ({ key: c.href, label: c.name, sub: c.parent, href: c.href, icon: "fa-angle-right" })),
      ].filter((t) => isRouteReady(t.href)),
    []
  );

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return targets.slice(0, 10);
    return targets.filter((t) => `${t.label} ${t.sub}`.toLowerCase().includes(q)).slice(0, 12);
  }, [query, targets]);

  return (
    <header className="adm-topbar no-print">
      {/* Below lg the nav is an off-canvas drawer, so the same corner button
          means two different things and is deliberately two buttons rather
          than one that has to guess the breakpoint in JS. */}
      <button type="button" onClick={onOpenNav} className="adm-icon-btn lg:hidden" aria-label="Open navigation">
        <i className="fas fa-bars" />
      </button>
      <button
        type="button"
        onClick={onToggleRail}
        className="adm-icon-btn hidden lg:grid"
        aria-label="Toggle navigation"
        title="Toggle navigation (Ctrl+B)"
      >
        <i className="fas fa-angles-left adm-rail-out" />
        <i className="fas fa-angles-right adm-rail-in" />
      </button>

      {/* Breadcrumb */}
      <div className="min-w-0 flex-1">
        <nav className="flex items-center gap-1.5 text-xs text-muted" aria-label="Breadcrumb">
          <Link href="/admin" className="transition hover:text-ink">
            Console
          </Link>
          {current && current.href !== "/admin" && (
            <>
              <i className="fas fa-angle-right text-[0.5625rem] text-faint" />
              <span className="truncate font-semibold text-ink">{current.name}</span>
            </>
          )}
        </nav>
      </div>

      {/* Jump-to */}
      <button
        type="button"
        onClick={() => setJumpOpen(true)}
        className="hidden h-[34px] items-center gap-2 rounded-lg border border-line bg-surface-2 px-3 text-xs text-muted transition hover:border-line-strong hover:text-ink md:flex"
      >
        <i className="fas fa-magnifying-glass text-[0.6875rem]" />
        Jump to…
        <kbd className="ml-1 rounded border border-line bg-surface px-1.5 py-0.5 text-[0.625rem] font-semibold text-faint">⌘K</kbd>
      </button>

      {/* Emergency */}
      <button
        type="button"
        onClick={() => setEmergencyOpen(true)}
        className="grid h-[34px] w-[34px] flex-none place-items-center rounded-lg border border-bad/40 bg-bad-soft text-[0.8125rem] font-semibold text-bad transition hover:bg-bad hover:text-white sm:w-auto sm:gap-2 sm:px-3"
        title="Raise a building emergency alert"
      >
        <i className="fas fa-tower-broadcast" />
        <span className="hidden text-xs font-bold sm:inline">Emergency</span>
      </button>

      <div className="relative flex items-center gap-2" ref={popRef}>
        {/* Alerts */}
        <button
          type="button"
          onClick={() => {
            setAlertsOpen((v) => !v);
            setMenuOpen(false);
          }}
          className="adm-icon-btn relative"
          aria-label="Alerts"
        >
          <i className="fas fa-bell" />
          <span className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-bad px-1 text-[0.5625rem] font-bold text-white">
            {ALERTS.length}
          </span>
        </button>

        <ThemeToggle className="!h-[34px] !w-[34px]" />

        {/* User */}
        <button
          type="button"
          onClick={() => {
            setMenuOpen((v) => !v);
            setAlertsOpen(false);
          }}
          className="flex h-[34px] flex-none items-center gap-2 rounded-lg border border-line bg-surface px-1.5 pr-2.5 transition hover:border-line-strong hover:bg-surface-2"
        >
          <Avatar name={viewer.fullName} size="xs" />
          <span className="hidden text-xs font-semibold text-ink sm:inline">{viewer.fullName.split(" ")[0]}</span>
          <i className="fas fa-chevron-down text-[0.5625rem] text-faint" />
        </button>

        {alertsOpen && (
          <div className="rise absolute right-0 top-12 z-50 w-80 overflow-hidden rounded-xl border border-line bg-surface shadow-lift">
            <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
              <p className="text-[0.8125rem] font-semibold text-ink">Alerts</p>
              <Badge tone="bad">{ALERTS.length} new</Badge>
            </div>
            <ul className="thin-scroll max-h-80 divide-y divide-line overflow-y-auto">
              {ALERTS.filter((a) => isRouteReady(a.href)).map((a) => (
                <li key={a.id}>
                  <Link href={a.href} onClick={() => setAlertsOpen(false)} className="flex gap-3 px-4 py-3 transition hover:bg-surface-2">
                    <i
                      className={`fas ${a.icon} mt-0.5 text-xs ${
                        a.tone === "bad" ? "text-bad" : a.tone === "warn" ? "text-warn" : "text-info"
                      }`}
                    />
                    <span className="min-w-0">
                      <span className="block text-[0.8125rem] font-semibold leading-snug text-ink">{a.title}</span>
                      <span className="mt-0.5 block text-[0.6875rem] leading-relaxed text-muted">{a.text}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}

        {menuOpen && (
          <div className="rise absolute right-0 top-12 z-50 w-60 overflow-hidden rounded-xl border border-line bg-surface shadow-lift">
            <div className="border-b border-line px-4 py-3">
              <p className="text-[0.8125rem] font-semibold text-ink">{viewer.fullName}</p>
              <p className="mt-0.5 truncate text-[0.6875rem] text-muted">{viewer.email}</p>
              <Badge tone="brand" className="mt-2">
                {viewer.roleName}
              </Badge>
            </div>
            <div className="p-1.5">
              {[
                { label: "Property settings", icon: "fa-gear", href: "/admin/settings" },
                { label: "Roles & permissions", icon: "fa-shield-halved", href: "/admin/users?tab=roles" },
                { label: "Audit trail", icon: "fa-clipboard-list", href: "/admin/users?tab=audit" },
              ]
                .filter((item) => isRouteReady(item.href))
                .map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[0.8125rem] font-medium text-ink-2 transition hover:bg-surface-2 hover:text-ink"
                >
                  <i className={`fas ${item.icon} w-3.5 text-center text-xs text-muted`} />
                  {item.label}
                </Link>
              ))}
              <SignOutButton className="mt-1 flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[0.8125rem] font-medium text-bad transition hover:bg-bad-soft">
                <i className="fas fa-arrow-right-from-bracket w-3.5 text-center text-xs" />
                Sign out
              </SignOutButton>
            </div>
          </div>
        )}
      </div>

      {/* Jump palette */}
      <Modal open={jumpOpen} onClose={() => setJumpOpen(false)} title="Jump to" subtitle="Search every module and sub-view" width="max-w-lg">
        <input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Type a module, tab or task…"
          className="mb-3 h-10 w-full rounded-lg border border-line bg-surface-2 px-3 text-sm text-ink outline-none focus:border-line-strong focus:bg-surface"
        />
        <ul className="space-y-1">
          {matches.map((m) => (
            <li key={m.key}>
              <Link
                href={m.href}
                onClick={() => {
                  setJumpOpen(false);
                  setQuery("");
                }}
                className="flex items-center gap-3 rounded-lg px-2.5 py-2 transition hover:bg-surface-2"
              >
                <i className={`fas ${m.icon} w-4 text-center text-xs text-muted`} />
                <span className="min-w-0 flex-1 truncate text-[0.8125rem] font-medium text-ink">{m.label}</span>
                <span className="flex-none text-[0.6875rem] text-faint">{m.sub}</span>
              </Link>
            </li>
          ))}
          {!matches.length && <li className="px-2.5 py-6 text-center text-xs text-muted">No match for “{query}”.</li>}
        </ul>
      </Modal>

      {/* Emergency */}
      <ConfirmDialog
        open={emergencyOpen && !emergencyArmed}
        onClose={() => setEmergencyOpen(false)}
        onConfirm={() => setEmergencyArmed(true)}
        title="Raise building emergency alert"
        confirmLabel="Raise alert now"
        message={`This pages every on-duty staff member, unlocks all stairwell doors and starts the evacuation roll-call for ${hostel.shortName}. Only use it for fire, gas, medical or security emergencies.`}
      />
      <Modal
        open={emergencyOpen && emergencyArmed}
        onClose={() => {
          setEmergencyOpen(false);
          setEmergencyArmed(false);
        }}
        title="Emergency alert raised"
        width="max-w-md"
        footer={
          <Button
            variant="outline"
            onClick={() => {
              setEmergencyOpen(false);
              setEmergencyArmed(false);
            }}
          >
            Close
          </Button>
        }
      >
        <div className="space-y-3">
          <p className="flex items-center gap-2 text-[0.8125rem] font-semibold text-bad">
            <i className="fas fa-tower-broadcast" />
            Alert broadcast at {fmtTime("21:42")} · {fmtDate(today(), { withYear: true })}
          </p>
          <ul className="space-y-2 text-[0.8125rem] text-ink-2">
            {[
              "11 staff devices paged; roll-call started",
              "Stairwell smart locks released on all 4 floors",
              "Warden and manager notified by SMS and call",
              `Local emergency line dialled: ${hostel.phone}`,
            ].map((line) => (
              <li key={line} className="flex items-start gap-2">
                <i className="fas fa-circle-check mt-0.5 flex-none text-xs text-ok" />
                {line}
              </li>
            ))}
          </ul>
          <p className="rounded-lg bg-surface-2 px-3 py-2.5 text-[0.6875rem] leading-relaxed text-muted">
            Every emergency activation is written to the audit trail with the operator, timestamp and device, and cannot be
            deleted.
          </p>
        </div>
      </Modal>
    </header>
  );
}
