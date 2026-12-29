"use client";

import React, { createContext, useContext, useMemo } from "react";

/* ==========================================================================
   VIEWER CONTEXT

   The signed-in user, resolved on the server and handed to client components
   so they can decide what to render.

   `useCan` decides VISIBILITY, never ACCESS. Every write it guards must call
   `requirePermission()` on the server too. Hiding a button stops an honest
   mistake; it stops nothing else.
   ========================================================================== */

const ViewerContext = createContext(null);

export function ViewerProvider({ viewer, children }) {
  /* `permissions` crosses from the server as an array; a Set makes the many
     per-render lookups O(1). */
  const value = useMemo(
    () => ({ ...viewer, permissionSet: new Set(viewer?.permissions ?? []) }),
    [viewer]
  );
  return <ViewerContext.Provider value={value}>{children}</ViewerContext.Provider>;
}

export function useViewer() {
  const viewer = useContext(ViewerContext);
  if (!viewer) {
    throw new Error("useViewer must be used inside the console shell.");
  }
  return viewer;
}

/**
 * True when the viewer holds any of the given permission codes.
 * Super admins hold everything implicitly, matching the server's `sessionHas`.
 *
 * @param {string|string[]} codes
 */
export function useCan(codes) {
  const viewer = useContext(ViewerContext);
  if (!viewer) return false;
  if (viewer.isSuperAdmin) return true;
  const list = Array.isArray(codes) ? codes : [codes];
  return list.some((code) => viewer.permissionSet.has(code));
}

/**
 * The same check as `useCan`, handed back as a predicate.
 *
 * Hooks cannot be called from inside a `.map`/`.filter` callback, so any list
 * that has to be permission-filtered in one place — the sidebar deciding which
 * modules a group still contains — needs the test as a value rather than as a
 * hook call per row.
 */
export function useCanFn() {
  const viewer = useContext(ViewerContext);
  if (!viewer) return () => false;
  if (viewer.isSuperAdmin) return () => true;
  return (codes) => {
    const list = Array.isArray(codes) ? codes : [codes];
    return list.some((code) => viewer.permissionSet.has(code));
  };
}

/** Renders children only when the viewer holds the permission. */
export function Can({ do: codes, fallback = null, children }) {
  const allowed = useCan(codes);
  return allowed ? children : fallback;
}
