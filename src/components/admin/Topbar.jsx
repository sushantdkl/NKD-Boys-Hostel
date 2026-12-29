"use client";

/* ==========================================================================
   CONSOLE HEADER STRIP
   Thin sticky bar above the content area: mobile nav trigger, breadcrumb,
   global jump-to search, emergency action, notifications, theme switch and
   the signed-in user menu.
   ========================================================================== */

import { Glyph } from "@/components/admin/Glyph";
import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { findNavItem, navIndex, navChildren, isRouteReady } from "@/lib/nav";
import { useViewer, useCanFn } from "@/components/admin/ViewerContext";
import SignOutButton from "@/components/admin/SignOutButton";
import { ThemeToggle } from "@/components/ThemeProvider";
import { Avatar, Badge, Modal } from "@/components/admin/ui";



export default function AdminTopbar({ alerts, onOpenNav, onToggleRail }) {
  const can = useCanFn();
  const viewer = useViewer();
  const hostel = { phone: viewer.hostelPhone };
  const pathname = usePathname() || "/admin";
  const current = findNavItem(pathname);

  const [jumpOpen, setJumpOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [emergencyOpen, setEmergencyOpen] = useState(false);

  const popRef = useRef(null);

  /* ⌘K / Ctrl-K opens the jump palette. */
  useEffect(() => {
    function onKey(e) {
      if (e.key === "Escape") {
        setMenuOpen(false);
        setAlertsOpen(false);
      }
      if (document.querySelector("dialog[open],.adm-main[inert]")) return;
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
        ...navChildren.map((c) => ({
          key: c.href,
          permission: c.permission,
          label: c.name,
          sub: c.parent,
          href: c.href,
          icon: "glyph-ChevronRight",
        })),
      ].filter((t) => isRouteReady(t.href)),
    [],
  );

  const matches = (() => {
    const q = query.trim().toLowerCase();
    const allowed = targets.filter(
      (t) => (!t.permission || can(t.permission)) && can(findNavItem(t.href.split("?")[0])?.access ?? findNavItem(t.href.split("?")[0])?.permission),
    );
    if (!q) return allowed.slice(0, 10);
    return allowed.filter((t) => `${t.label} ${t.sub}`.toLowerCase().includes(q)).slice(0, 12);
  })();

  return (
    <header className="adm-topbar no-print">
      {/* Below lg the nav is an off-canvas drawer, so the same corner button
          means two different things and is deliberately two buttons rather
          than one that has to guess the breakpoint in JS. */}
      <button type="button" onClick={onOpenNav} className="adm-icon-btn lg:hidden" aria-label="Open navigation">
        <Glyph className="glyph-Menu" />
      </button>
      <button
        type="button"
        onClick={onToggleRail}
        className="adm-icon-btn hidden lg:grid"
        aria-label="Toggle navigation"
        title="Toggle navigation (Ctrl+B)"
      >
        <Glyph className="glyph-PanelLeftClose adm-rail-out" />
        <Glyph className="glyph-PanelLeftOpen adm-rail-in" />
      </button>

      {/* Breadcrumb */}
      <div className="min-w-0 flex-1">
        <nav className="hidden items-center gap-1.5 text-xs text-muted sm:flex" aria-label="Breadcrumb">
          <Link href="/admin" className="transition hover:text-ink">
            {viewer.hostelName} · {viewer.businessDate}
          </Link>
          {current && current.href !== "/admin" && (
            <>
              <Glyph className="glyph-ChevronRight text-caption text-faint" />
              <span className="truncate font-semibold text-ink">{current.name}</span>
            </>
          )}
        </nav>
      </div>

      {/* Jump-to */}
      <button
        type="button"
        onClick={() => setJumpOpen(true)}
        title="Search modules"
        aria-keyshortcuts="Control+k Meta+k"
        className="flex h-[34px] items-center gap-2 rounded-lg border border-line bg-surface-2 px-2 text-xs text-muted transition hover:border-line-strong hover:text-ink md:w-52"
      >
        <Glyph className="glyph-Search text-caption" />
        <span className="sr-only md:not-sr-only">Search modules</span>
        <kbd
          aria-hidden
          className="ml-auto hidden md:inline rounded border border-line bg-surface px-1.5 py-0.5 text-caption font-semibold text-faint"
        >
          ⌘K
        </kbd>
      </button>

      {/* Emergency */}
      {hostel.phone && <button
        type="button"
        onClick={() => setEmergencyOpen(true)}
        className="flex size-[34px] flex-none items-center justify-center gap-2 rounded-lg text-bad hover:bg-bad-soft sm:w-auto sm:px-2"
        title="Emergency contact"
        aria-label="Emergency contact"
      >
        <Glyph className="glyph-PhoneCall" />
        <span className="hidden text-xs font-bold sm:inline">Emergency</span>
      </button>}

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
          aria-expanded={alertsOpen}
        >
          <Glyph className="glyph-Bell" />
          {alerts.length > 0 && (
            <span className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-bad px-1 text-caption font-bold text-surface">
              {alerts.length}
            </span>
          )}
        </button>

        <ThemeToggle className="!h-[34px] !w-[34px]" />

        {/* User */}
        <button
          type="button"
          onClick={() => {
            setMenuOpen((v) => !v);
            setAlertsOpen(false);
          }}
          title="Account menu"
          aria-expanded={menuOpen}
          className="flex h-[34px] flex-none items-center gap-2 rounded-lg border border-line bg-surface px-1.5 pr-2.5 transition hover:border-line-strong hover:bg-surface-2"
        >
          <span aria-hidden>
            <Avatar name={viewer.fullName} size="xs" />
          </span>
          <span className="sr-only sm:not-sr-only sm:text-xs sm:font-semibold sm:text-ink">{viewer.roleName}</span>
          <Glyph className="glyph-ChevronDown text-caption text-faint" />
        </button>

        {alertsOpen && (
          <div className="rise absolute right-0 top-12 z-50 w-80 max-w-[92vw] overflow-hidden rounded-xl border border-line bg-surface shadow-lift">
            <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
              <p className="text-body font-semibold text-ink">Alerts</p>
            </div>
            {alerts.length === 0 && <p className="p-4 text-muted">No pending alerts.</p>}
            {alerts.map((a) => (
              <Link
                key={a.href}
                href={a.href}
                onClick={() => setAlertsOpen(false)}
                className="flex items-center justify-between gap-2 px-4 py-3 hover:bg-surface-2"
              >
                {a.title}
                <Badge tone="warn">{a.count}</Badge>
              </Link>
            ))}
          </div>
        )}

        {menuOpen && (
          <div className="rise absolute right-0 top-12 z-50 w-60 overflow-hidden rounded-xl border border-line bg-surface shadow-lift">
            <div className="border-b border-line px-4 py-3">
              <p className="text-body font-semibold text-ink">{viewer.fullName}</p>
              <p className="mt-0.5 truncate text-caption text-muted">{viewer.email}</p>
              <Badge tone="brand" className="mt-2">
                {viewer.roleName}
              </Badge>
            </div>
            <div className="p-1.5">
              {[
                { label: "Property settings", icon: "glyph-Settings", href: "/admin/settings" },
                {
                  label: "Roles & permissions",
                  permission: "users.role.view",
                  icon: "glyph-ShieldCheck",
                  href: "/admin/users?tab=roles",
                },
                {
                  label: "Audit trail",
                  permission: "users.audit.view",
                  icon: "glyph-ClipboardList",
                  href: "/admin/users?tab=audit",
                },
              ]
                .filter(
                  (item) =>
                    isRouteReady(item.href) &&
                    (!item.permission || can(item.permission)) &&
                    can(findNavItem(item.href.split("?")[0])?.permission),
                )
                .map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-body font-medium text-ink-2 transition hover:bg-surface-2 hover:text-ink"
                  >
                    <Glyph className={`${item.icon} w-3.5 text-center text-xs text-muted`} />
                    {item.label}
                  </Link>
                ))}
              <SignOutButton className="mt-1 flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-body font-medium text-bad transition hover:bg-bad-soft">
                <Glyph className="glyph-LogOut w-3.5 text-center text-xs" />
                Sign out
              </SignOutButton>
            </div>
          </div>
        )}
      </div>

      {/* Jump palette */}
      <Modal
        open={jumpOpen}
        onClose={() => setJumpOpen(false)}
        title="Jump to"
        subtitle="Search every module and sub-view"
        width="max-w-lg"
      >
        <input
          aria-label="Search modules and tabs"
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
                <Glyph className={`${m.icon} w-4 text-center text-xs text-muted`} />
                <span className="min-w-0 flex-1 truncate text-body font-medium text-ink">{m.label}</span>
                <span className="flex-none text-caption text-faint">{m.sub}</span>
              </Link>
            </li>
          ))}
          {!matches.length && (
            <li className="px-2.5 py-6 text-center text-xs text-muted">No match for “{query}”.</li>
          )}
        </ul>
      </Modal>

      {/* Emergency */}
      <Modal
        open={emergencyOpen}
        onClose={() => setEmergencyOpen(false)}
        title="Emergency contact"
        width="max-w-sm"
      >
        <p className="text-sm text-muted">
          Call the hostel directly. This console cannot dispatch help, notify staff or release doors.
        </p>
        <a
          className="mt-4 block rounded-lg bg-brand p-3 text-center font-semibold text-brand-ink"
          href={`tel:${hostel.phone?.replace(/[^+0-9]/g, "")}`}
        >
          Call {hostel.phone}
        </a>
      </Modal>
    </header>
  );
}
