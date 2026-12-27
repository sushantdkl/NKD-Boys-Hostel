"use client";

/* ==========================================================================
   CONSOLE SIDEBAR

   A 268px light rail: brand tile, modules grouped by the part of the business
   they belong to (Overview / Operations / Finance / Organisation /
   Administration), children expanding inline to deep-link a tab on the parent
   module page, and the signed-in user pinned to the bottom.

   Collapsing to the 76px icon rail is a pure CSS state driven by `data-rail`
   on <html> — nothing here unmounts, so a collapsed nav keeps whichever group
   the user had open and restores it intact on expand.
   ========================================================================== */

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { navGroups, readyCount, moduleCount } from "@/lib/nav";
import { hostel } from "@/lib/hostel";
import { useCanFn, useViewer } from "@/components/admin/ViewerContext";
import SignOutButton from "@/components/admin/SignOutButton";
import { Avatar } from "@/components/admin/ui";

export default function AdminSidebar({ open = false, onClose, onToggleRail }) {
  const viewer = useViewer();
  const pathname = usePathname() || "/admin";
  const searchParams = useSearchParams();
  const activeTab = searchParams?.get("tab") || null;

  /* The group owning the current route is expanded by default, derived from the
     pathname rather than synced into state by an effect. `overrides` records only
     the groups the user has explicitly toggled, so opening another group never
     collapses the current one and navigating re-derives the default. */
  const [overrides, setOverrides] = useState({});

  const ownerName = useMemo(() => {
    const owner = navGroups
      .flatMap((g) => g.sections)
      .find((s) => s.children && (pathname === s.href || pathname.startsWith(`${s.href}/`)));
    return owner?.name || null;
  }, [pathname]);

  const isExpanded = (name) => overrides[name] ?? name === ownerName;

  function toggleGroup(name) {
    setOverrides((prev) => ({ ...prev, [name]: !(prev[name] ?? name === ownerName) }));
  }

  function isActive(section) {
    if (section.href === "/admin") return pathname === "/admin";
    return pathname === section.href || pathname.startsWith(`${section.href}/`);
  }

  return (
    <>
      {/* Mobile scrim */}
      {open && (
        <div
          className="fixed inset-0 z-[55] bg-black/45 backdrop-blur-sm lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside className="adm-nav no-print" data-open={open ? "true" : "false"} aria-label="Console navigation">
        {/* Brand */}
        <div className="adm-nav-brand flex items-center gap-2.5 border-b border-[color:var(--nav-line)] px-4 py-3">
          <Link href="/admin" className="flex min-w-0 flex-1 items-center gap-2.5" title={hostel.legalName}>
            <span className="grid h-9 w-9 flex-none place-items-center rounded-[10px] bg-brand text-sm font-bold text-brand-ink">
              <i className="fas fa-building-columns" />
            </span>
            <span className="adm-nav-label min-w-0">
              <span className="block truncate text-[0.8125rem] font-bold leading-tight text-ink">{hostel.shortName}</span>
              <span className="block truncate text-[0.6875rem] leading-tight text-muted">Management Console</span>
            </span>
          </Link>

          {/* Desktop collapses to the rail; mobile dismisses the drawer. */}
          <button
            type="button"
            onClick={onToggleRail}
            className="adm-rail-hide hidden h-8 w-8 flex-none place-items-center rounded-lg text-muted transition hover:bg-surface-2 hover:text-ink lg:grid"
            aria-label="Collapse navigation"
            title="Collapse navigation (Ctrl+B)"
          >
            <i className="fas fa-angles-left adm-rail-out text-xs" />
            <i className="fas fa-angles-right adm-rail-in text-xs" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="grid h-8 w-8 flex-none place-items-center rounded-lg text-muted transition hover:bg-surface-2 hover:text-ink lg:hidden"
            aria-label="Close navigation"
          >
            <i className="fas fa-xmark" />
          </button>
        </div>

        {/* Modules, grouped */}
        <nav className="adm-nav-scroll">
          {navGroups.map((group) => (
            <NavGroup
              key={group.name}
              group={group}
              activeTab={activeTab}
              isActive={isActive}
              isExpanded={isExpanded}
              onToggle={toggleGroup}
              onClose={onClose}
            />
          ))}

          <p className="adm-nav-section">Public site</p>
          <Link href="/" onClick={onClose} className="adm-nav-item" target="_blank" title="View website">
            <i className="fas fa-arrow-up-right-from-square" />
            <span className="adm-nav-label min-w-0 flex-1 truncate">View website</span>
          </Link>

          <p className="adm-rail-hide mt-3 px-3 text-[0.625rem] leading-relaxed text-faint">
            <span className="tnum font-bold text-muted">
              {readyCount}/{moduleCount}
            </span>{" "}
            modules live
          </p>
        </nav>

        {/* Signed-in user */}
        <div className="adm-nav-foot flex items-center gap-2.5 border-t border-[color:var(--nav-line)] px-3 py-3">
          <Avatar name={viewer.fullName} size="sm" />
          <span className="adm-nav-label min-w-0 flex-1">
            <span className="block truncate text-[0.75rem] font-semibold leading-tight text-ink">{viewer.fullName}</span>
            <span className="block truncate text-[0.6875rem] leading-tight text-muted">{viewer.email}</span>
          </span>
          <SignOutButton
            className="adm-rail-hide grid h-8 w-8 flex-none place-items-center rounded-lg text-muted transition hover:bg-surface-2 hover:text-bad"
            title="Sign out"
          >
            <i className="fas fa-arrow-right-from-bracket" />
          </SignOutButton>
        </div>
      </aside>
    </>
  );
}

/* A labelled band of modules. The caption is dropped entirely when every
   module inside it is hidden by permission, so a limited role never sees an
   empty "Finance" heading with nothing under it. */
function NavGroup({ group, activeTab, isActive, isExpanded, onToggle, onClose }) {
  const can = useCanFn();
  const visible = group.sections.filter((section) => can(section.permission));
  if (visible.length === 0) return null;

  return (
    <>
      <p className="adm-nav-section">{group.name}</p>
      {visible.map((section) => (
        <NavSection
          key={section.name}
          section={section}
          activeTab={activeTab}
          isActive={isActive(section)}
          isOpen={isExpanded(section.name)}
          onToggle={() => onToggle(section.name)}
          onClose={onClose}
        />
      ))}
    </>
  );
}

/* One module row plus its children.
 *
 * In rail mode CSS hides the chevron and the child list, so the row behaves as
 * a plain link to the module — the tab is still one click away on the page
 * itself. */
function NavSection({ section, activeTab, isActive, isOpen, onToggle, onClose }) {
  const hasChildren = Boolean(section.children?.length);

  return (
    <div>
      <div className="adm-nav-row flex items-stretch gap-1">
        {/* An unready module has no route yet, so it renders as inert text
            rather than a link that would 404. */}
        {section.ready ? (
          <Link
            href={section.href}
            onClick={onClose}
            className="adm-nav-item flex-1"
            data-active={isActive ? "true" : "false"}
            title={section.name}
            aria-current={isActive ? "page" : undefined}
          >
            <i className={`fas ${section.icon}`} />
            <span className="adm-nav-label min-w-0 flex-1 truncate">{section.name}</span>
            {hasChildren && <span className="adm-nav-count">{section.children.length}</span>}
          </Link>
        ) : (
          <span
            className="adm-nav-item flex-1"
            data-active="false"
            data-disabled="true"
            title={`${section.name} — not built yet`}
            aria-disabled="true"
          >
            <i className={`fas ${section.icon}`} />
            <span className="adm-nav-label min-w-0 flex-1 truncate">{section.name}</span>
            {hasChildren && <span className="adm-nav-count">{section.children.length}</span>}
          </span>
        )}

        {hasChildren && (
          <button
            type="button"
            onClick={onToggle}
            className="adm-nav-item adm-nav-chevbtn !w-auto !px-1.5"
            data-expanded={isOpen ? "true" : "false"}
            aria-expanded={isOpen}
            aria-label={`${isOpen ? "Collapse" : "Expand"} ${section.name}`}
          >
            <i className="fas fa-chevron-right adm-nav-chev" />
          </button>
        )}
      </div>

      {hasChildren && (
        <div className="adm-nav-sub" data-open={isOpen ? "true" : "false"}>
          <div>
            <div>
              {section.children.map((child) => {
                if (!child.ready) {
                  return (
                    <span
                      key={child.tab}
                      className="adm-nav-child"
                      data-active="false"
                      data-disabled="true"
                      aria-disabled="true"
                      title={`${child.name} — not built yet`}
                    >
                      {child.name}
                    </span>
                  );
                }
                return (
                  <Link
                    key={child.tab}
                    href={`${section.href}?tab=${child.tab}`}
                    onClick={onClose}
                    className="adm-nav-child"
                    data-active={isActive && activeTab === child.tab ? "true" : "false"}
                  >
                    {child.name}
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
