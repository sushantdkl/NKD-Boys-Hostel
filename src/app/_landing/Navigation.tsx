"use client";

import { useState, useRef } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";
import { Brand } from "@/components/Brand";
import { ThemeToggle } from "@/components/ThemeProvider";
import { navItems } from "./content";

export function Navigation() {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  return (
    <header
      className="sticky top-0 z-30 border-b border-line bg-surface"
      onKeyDown={(e) => {
        if (open && e.key === "Escape") {
          setOpen(false);
          button.current?.focus();
        }
      }}
    >
      <div className="site-width flex min-h-18 items-center gap-3">
        <a href="#home" className="mr-auto flex items-center gap-2.5" onClick={() => setOpen(false)}>
          <Brand />
        </a>
        <nav
          id="site-nav"
          aria-label="Main navigation"
          className={`${open ? "flex" : "hidden"} absolute inset-x-0 top-full flex-col gap-1 border-b border-line bg-surface px-5 py-3 text-sm font-medium lg:static lg:flex lg:flex-row lg:items-center lg:gap-6 lg:border-0`}
        >
          {navItems.slice(1).map((label) => (
            <a
              key={label}
              onClick={() => setOpen(false)}
              className="py-2 hover:text-brand hover:underline"
              href={label === "Resident life" ? "#reviews" : "#" + label.toLowerCase()}
            >
              {label}
            </a>
          ))}
          <Link href="/admin" className="py-2 text-muted hover:text-brand">
            Staff login
          </Link>
        </nav>
        <ThemeToggle />
        <button
          ref={button}
          type="button"
          className="adm-icon-btn lg:hidden"
          aria-expanded={open}
          aria-controls="site-nav"
          aria-label="Navigation"
          onClick={() => setOpen(!open)}
        >
          {open ? <X size={18} /> : <Menu size={18} />}
        </button>
      </div>
    </header>
  );
}
