"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import AdminSidebar from "@/components/admin/Sidebar";
import AdminTopbar from "@/components/admin/Topbar";
import AdminFooter from "@/components/admin/AdminFooter";
import { ViewerProvider } from "@/components/admin/ViewerContext";

/* `data-scope="admin"` swaps the semantic token block, so the whole console
   re-themes without a single `dark:` or scope-specific utility class.

   This component exists to keep the mobile drawer state on the client while
   the layout above it stays a server component that can resolve the session.

   The desktop rail is deliberately NOT React state. Like the theme, it is a
   `data-rail` flag on <html> written pre-paint by the bootstrap script in
   app/layout.jsx, with the collapsed layout expressed entirely in CSS. That
   buys three things a useState could not: the rail is already correct on the
   very first paint, there is nothing for hydration to mismatch on, and
   collapsing never re-renders the nav — so whichever module group the user had
   expanded survives a collapse and comes back intact.

   The sidebar reads `?tab=` to highlight the active child, which makes it a
   useSearchParams consumer — hence the Suspense boundary. */

const RAIL_KEY = "nkd-console-rail";

export default function ConsoleShell({ viewer, children }) {
  const [navOpen, setNavOpen] = useState(false);

  const toggleRail = useCallback(() => {
    const root = document.documentElement;
    const next = root.dataset.rail === "1" ? "0" : "1";
    root.dataset.rail = next;
    try {
      window.localStorage.setItem(RAIL_KEY, next);
    } catch {
      /* private mode — the choice still applies for this session */
    }
  }, []);

  /* Ctrl/⌘-B, the near-universal sidebar shortcut. */
  useEffect(() => {
    function onKey(e) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        toggleRail();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggleRail]);

  return (
    <ViewerProvider viewer={viewer}>
      <div className="adm-shell" data-scope="admin">
        <Suspense fallback={<aside className="adm-nav no-print" data-open="false" />}>
          <AdminSidebar open={navOpen} onClose={() => setNavOpen(false)} onToggleRail={toggleRail} />
        </Suspense>

        <div className="adm-main">
          <AdminTopbar onOpenNav={() => setNavOpen(true)} onToggleRail={toggleRail} />
          <main className="adm-body">{children}</main>
          <AdminFooter />
        </div>
      </div>
    </ViewerProvider>
  );
}
