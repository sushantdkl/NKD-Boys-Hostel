"use client";

import React, { createContext, useCallback, useContext, useSyncExternalStore } from "react";

/* ==========================================================================
   THEME
   Light is the default. The choice persists in localStorage under `nkd-theme`
   and is applied pre-paint by the bootstrap script in app/layout.jsx, so there
   is no flash of the wrong theme on load.
   ========================================================================== */

const STORAGE_KEY = "nkd-theme";

const ThemeContext = createContext({
  theme: "light",
  isDark: false,
  setTheme: () => {},
  toggle: () => {},
});

/* The <html> element is the single source of truth: the pre-paint bootstrap in
   app/layout.jsx writes it before React mounts, so subscribing to it here means
   no re-sync effect and no flash. Server snapshot is "light", matching the
   default the bootstrap falls back to. */
const listeners = new Set();

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot() {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

function getServerSnapshot() {
  return "light";
}

export function ThemeProvider({ children }) {
  const theme = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const setTheme = useCallback((next) => {
    const value = next === "dark" ? "dark" : "light";
    const root = document.documentElement;
    root.classList.toggle("dark", value === "dark");
    root.dataset.theme = value;
    root.style.colorScheme = value;
    try {
      window.localStorage.setItem(STORAGE_KEY, value);
    } catch {
      /* private mode — the in-memory choice still applies for this session */
    }
    listeners.forEach((listener) => listener());
  }, []);

  const toggle = useCallback(() => {
    setTheme(theme === "dark" ? "light" : "dark");
  }, [theme, setTheme]);

  return (
    <ThemeContext.Provider value={{ theme, isDark: theme === "dark", setTheme, toggle }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}

/** Light / dark switch. Renders on the console header strip. */
export function ThemeToggle({ className = "" }) {
  const { isDark, toggle } = useTheme();
  return (
    <button
      type="button"
      onClick={toggle}
      title={isDark ? "Switch to light mode" : "Switch to dark mode"}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      className={`grid h-9 w-9 flex-none place-items-center rounded-lg border border-line bg-surface text-[0.8125rem] text-muted transition hover:border-line-strong hover:text-ink ${className}`}
    >
      <i className={`fas ${isDark ? "fa-sun" : "fa-moon"}`} />
    </button>
  );
}

/** Chart palette. Kept theme-aware for the SVG charts in components/admin/charts.jsx. */
export function useChartTheme() {
  const { isDark } = useTheme();
  return {
    dark: isDark,
    grid: isDark ? "rgba(161,161,170,0.16)" : "rgba(113,113,122,0.16)",
    tick: isDark ? "#a1a1aa" : "#71717a",
    label: isDark ? "#fafafa" : "#09090b",
    tooltipBg: isDark ? "#18181b" : "#ffffff",
    tooltipBorder: isDark ? "#27272a" : "#e4e4e7",
    surface: isDark ? "#18181b" : "#ffffff",
    series: {
      blue: "#3b82f6",
      green: "#22c55e",
      amber: "#eab308",
      purple: "#a855f7",
      red: "#ef4444",
      teal: "#14b8a6",
      slate: isDark ? "#52525b" : "#d4d4d8",
    },
  };
}
