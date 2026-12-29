"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ChevronRight, ExternalLink, X } from "lucide-react";
import { navGroups } from "@/lib/nav";
import { Brand } from "@/components/Brand";
import { useCanFn, useViewer } from "./ViewerContext";
import { Glyph } from "./Glyph";

export default function AdminSidebar({ open, onClose }) {
  const path = usePathname();
  const tab = useSearchParams().get("tab");
  const can = useCanFn();
  const viewer = useViewer();
  const [expanded, setExpanded] = useState({});
  return (
    <aside id="navigation" className="adm-nav no-print" data-open={open} aria-label="Console navigation">
      <div className="adm-nav-brand flex h-16 shrink-0 items-center gap-2 border-b border-line px-4">
        <Link href="/admin" title={viewer.hostelName} onClick={onClose} className="flex flex-1 items-center gap-2.5">
          <Brand consoleMode name={viewer.hostelName} />
        </Link>
        <button className="adm-icon-btn lg:hidden" aria-label="Close navigation" onClick={onClose}>
          <X size={18} />
        </button>
      </div>
      <nav className="adm-nav-scroll" aria-label="Modules">
        {navGroups.map((group) => {
          const sections = group.sections.filter((item) => item.ready && can(item.access ?? item.permission));
          if (!sections.length) return null;
          return (
            <div key={group.name}>
              {group.name !== "Overview" && <p className="adm-nav-section">{group.name}</p>}
              {sections.map((item) => {
                const current = path === item.href;
                const children =
                  item.children?.filter((child) => child.ready && (!child.permission || can(child.permission))) ??
                  [];
                const active = children.find((child) => child.tab === tab) ?? children[0];
                const shown = expanded[item.href] ?? current;
                return (
                  <div key={item.href}>
                    <div className="adm-nav-row flex gap-0.5">
                      <Link
                        href={item.href}
                        onClick={onClose}
                        title={item.name}
                        aria-label={item.name}
                        aria-current={current ? "page" : undefined}
                        data-active={current}
                        className="adm-nav-item flex-1"
                      >
                        <Glyph className={item.icon} />
                        <span className="adm-nav-label truncate">{item.name}</span>
                      </Link>
                      {children.length > 1 && (
                        <button
                          type="button"
                          className="adm-nav-item adm-nav-chevbtn !w-auto !px-1.5"
                          aria-label={`${shown ? "Collapse" : "Expand"} ${item.name}`}
                          aria-expanded={shown}
                          data-expanded={shown}
                          onClick={() => setExpanded({ ...expanded, [item.href]: !shown })}
                        >
                          <ChevronRight className="adm-nav-chev" />
                        </button>
                      )}
                    </div>
                    {shown && children.length > 1 && (
                      <div className="adm-nav-sub" data-open="true">
                        <div>
                          <div>
                            {children.map((child) => (
                              <Link
                                key={child.tab}
                                href={`${item.href}?tab=${child.tab}`}
                                onClick={onClose}
                                data-active={current && active === child}
                                aria-current={current && active === child ? "location" : undefined}
                                className="adm-nav-child"
                              >
                                {child.name}
                              </Link>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          );
        })}
      </nav>
      <div className="border-t border-line p-3">
        <Link
          className="adm-nav-item"
          title="View website"
          aria-label="View website"
          target="_blank"
          href="/"
          onClick={onClose}
        >
          <ExternalLink />
          <span className="adm-nav-label">View website</span>
        </Link>
      </div>
    </aside>
  );
}
