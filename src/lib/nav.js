/* Modules and their deep-linked tabs share this catalogue across server pages,
   sidebar and search. Unready views remain directly addressable for their
   explanatory empty states. A tab permission supplements the module gate. */
export const navSections = [
  {
    name: "Dashboard",
    group: "Overview",
    href: "/admin",
    permission: "dashboard.view",
    icon: "glyph-LayoutDashboard",
    ready: true,
  },
  {
    name: "Rooms & Beds",
    group: "Operations",
    href: "/admin/rooms",
    permission: "rooms.room.view",
    icon: "glyph-BedDouble",
    ready: true,
    children: [
      { name: "Bed Map", tab: "bed-map", ready: true },
      { name: "Rooms", tab: "rooms", ready: true },
      { name: "Room Types", tab: "types", ready: true },
      { name: "Bookings", tab: "bookings", ready: false },
      { name: "Check-in / Check-out", tab: "checkin", ready: true },
      { name: "Channel Integrations", tab: "channels", ready: false },
    ],
  },
  {
    name: "Residents & Guests",
    group: "Operations",
    href: "/admin/residents",
    permission: "residents.resident.view",
    icon: "glyph-Users",
    ready: true,
    children: [
      { name: "Residents", tab: "residents", ready: true },
      { name: "Short-stay Guests", tab: "guests", ready: true },
      { name: "Inquiries", tab: "inquiries", permission: "residents.resident.create", ready: true },
      { name: "Admissions", tab: "admissions", permission: "residents.resident.create", ready: true },
      { name: "Attendance & Leave", tab: "attendance", permission: "attendance.event.view", ready: true },
      { name: "Documents & KYC", tab: "kyc", permission: "residents.document.view", ready: true },
    ],
  },
  {
    name: "Mess & Kitchen",
    group: "Operations",
    href: "/admin/mess",
    permission: "mess.plan.view",
    icon: "glyph-Utensils",
    ready: true,
    children: [
      { name: "Menu Planner", tab: "menu", ready: true },
      { name: "Meal Counts", tab: "counts", ready: true },
      { name: "Meal Plans", tab: "kot", ready: true },
      { name: "Kitchen Stock", tab: "stock", ready: true },
      { name: "Purchases", tab: "purchases", ready: false },
    ],
  },
  {
    name: "Billing & Invoicing",
    group: "Finance",
    href: "/admin/billing",
    permission: "billing.invoice.view",
    icon: "glyph-ReceiptText",
    ready: true,
    children: [
      { name: "Pending Bills", tab: "pending", ready: true },
      { name: "Paid Bills", tab: "paid", ready: true },
      { name: "Payments", tab: "payments", permission: "billing.payment.view", ready: true },
      { name: "Expenses", tab: "expenses", permission: "accounts.expense.view", ready: true },
      { name: "Tax & Billing Settings", tab: "tax", ready: true },
    ],
  },
  {
    name: "Accounts",
    group: "Finance",
    href: "/admin/accounts",
    permission: "accounts.ledger.view",
    icon: "glyph-Scale",
    ready: true,
    children: [
      { name: "Ledger Overview", tab: "overview", ready: true },
      { name: "Credit", tab: "credit", ready: true },
      { name: "Debit", tab: "debit", ready: true },
      { name: "Vendors", tab: "vendors", permission: "accounts.vendor.view", ready: true },
      { name: "Overdue Ageing", tab: "overdue", ready: true },
    ],
  },
  {
    name: "Housekeeping",
    group: "Operations",
    href: "/admin/housekeeping",
    permission: "housekeeping.task.view",
    icon: "glyph-BrushCleaning",
    ready: true,
    children: [
      { name: "Cleaning Tasks", tab: "tasks", ready: true },
      { name: "Maintenance", tab: "maintenance", permission: "maintenance.request.view", ready: true },
      { name: "Daily Report", tab: "report", ready: true },
    ],
  },
  {
    name: "Laundry",
    group: "Operations",
    href: "/admin/laundry",
    permission: "laundry.order.view",
    icon: "glyph-Shirt",
    ready: true,
    children: [
      { name: "Laundry Orders", tab: "orders", ready: true },
      { name: "Item Pricing", tab: "pricing", ready: true },
      { name: "Delivery Status", tab: "delivery", ready: true },
    ],
  },
  {
    name: "Inventory & Assets",
    group: "Operations",
    href: "/admin/inventory",
    permission: "inventory.stock.view",
    icon: "glyph-Boxes",
    ready: true,
    children: [
      { name: "Stock Management", tab: "stock", ready: true },
      { name: "Furniture & Assets", tab: "furniture", permission: "inventory.asset.view", ready: true },
      { name: "Suppliers", tab: "suppliers", ready: true },
      { name: "Purchase Orders", tab: "orders", ready: true },
    ],
  },
  {
    name: "Staff Management",
    group: "Organisation",
    href: "/admin/staff",
    permission: "staff.record.view",
    icon: "glyph-Contact",
    ready: true,
    children: [
      { name: "Employee Records", tab: "records", ready: true },
      { name: "Shift Schedules", tab: "schedules", ready: true },
      { name: "Payroll", tab: "payroll", permission: "staff.payroll.view", ready: true },
      { name: "Attendance & Leave", tab: "attendance", ready: true },
    ],
  },
  {
    name: "Visitors & Complaints",
    group: "Organisation",
    href: "/admin/notices",
    permission: "notices.notice.view",
    access: ["notices.visitor.view", "complaints.complaint.view"],
    icon: "glyph-Megaphone",
    ready: true,
    children: [
      { name: "Complaints", tab: "complaints", permission: "complaints.complaint.view", ready: true },
      { name: "Notice Board", tab: "notices", ready: false },
      { name: "Visitor Log", tab: "visitors", permission: "notices.visitor.view", ready: true },
    ],
  },
  {
    name: "User Management",
    group: "Administration",
    href: "/admin/users",
    permission: "users.user.view",
    icon: "glyph-ShieldCheck",
    ready: true,
    children: [
      { name: "User Accounts", tab: "users", ready: true },
      { name: "Roles & Permissions", tab: "roles", permission: "users.role.view", ready: true },
      { name: "Active Sessions", tab: "sessions", permission: "users.session.view", ready: true },
      { name: "Audit & Security", tab: "audit", permission: "users.audit.view", ready: true },
    ],
  },
  {
    name: "Reports & Analytics",
    group: "Administration",
    href: "/admin/reports",
    permission: "reports.report.view",
    icon: "glyph-ChartColumn",
    ready: true,
    children: [
      { name: "Occupancy Reports", tab: "occupancy", ready: true },
      { name: "Revenue Reports", tab: "revenue", ready: true },
      { name: "Staff Reports", tab: "staff", ready: true },
    ],
  },
  {
    name: "Settings",
    group: "Administration",
    href: "/admin/settings",
    permission: "settings.setting.view",
    icon: "glyph-Settings",
    ready: true,
    children: [
      { name: "Configuration", tab: "configuration", ready: true },
      { name: "Change History", tab: "history", ready: true },
    ],
  },
];

/** Ordered sidebar groups, derived from the sections so the two cannot drift.
    A section with no `group` falls into a trailing "Modules" bucket rather
    than vanishing, so adding a nav entry can never silently hide it. */
export const navGroups = navSections.reduce((groups, section) => {
  const name = section.group || "Modules";
  const found = groups.find((g) => g.name === name);
  if (found) found.sections.push(section);
  else groups.push({ name, sections: [section] });
  return groups;
}, []);

/** Flat list of every top-level entry, for breadcrumbs and lookup. */
export const navIndex = navSections.map(({ children, ...item }) => ({
  ...item,
  childCount: children?.length ?? 0,
}));

/** Every child as `{ name, href, parent }`, for global search. */
export const navChildren = navSections.flatMap((section) =>
  (section.children || []).map((child) => ({
    ...child,
    parent: section.name,
    href: `${section.href}?tab=${child.tab}`,
  }))
);

/** Longest-prefix match, so detail routes resolve to their parent module. */
export function findNavItem(pathname) {
  if (!pathname) return null;
  const exact = navIndex.find((item) => item.href === pathname);
  if (exact) return exact;
  return (
    navIndex
      .filter((item) => item.href !== "/admin" && pathname.startsWith(`${item.href}/`))
      .sort((a, b) => b.href.length - a.href.length)[0] || null
  );
}

/** Tab list for a module page, derived from the nav so the two never drift. */
export function tabsFor(href) {
  const section = navSections.find((s) => s.href === href);
  return (section?.children || []).map((c) => ({ id: c.tab, label: c.name, ready: c.ready, permission: c.permission }));
}

/**
 * The tab a module page should render for a (possibly bogus) `?tab=` value.
 *
 * Unready tabs are deliberately still resolvable: a module page answers for
 * them with an explanation of what is not built yet, which is more useful than
 * silently bouncing the visitor to a different tab than the URL asked for.
 */
export function resolveTab(href, requested, fallback) {
  const tabs = tabsFor(href);
  if (tabs.some((t) => t.id === requested)) return requested;
  return fallback ?? tabs[0]?.id ?? null;
}

export const moduleCount = navSections.length;
export const readyCount = navSections.filter((s) => s.ready).length;
export const totalCount = navSections.length + navChildren.length;

/* --------------------------------------------------------------------------
   ROUTE READINESS
   Single source of truth for "does this href resolve to a page that exists?".
   Call sites outside the sidebar (dashboard CTAs, topbar notifications, footer
   links) run their targets through `hrefIfReady` so an unbuilt module renders
   as inert UI instead of a 404. Both Button and StatCard fall back to a
   non-navigating element when `href` is undefined.
   -------------------------------------------------------------------------- */

/** Routes that exist outside the module nav. */
const STANDALONE_ROUTES = new Set(["/", "/login", "/admin/login"]);

/** True when `href` resolves to a route that actually exists today. */
export function isRouteReady(href) {
  if (!href) return false;
  const [path, query = ""] = String(href).split("?");
  if (STANDALONE_ROUTES.has(path)) return true;

  const section = navSections.find((s) => s.href === path);
  if (!section?.ready) return false;

  const tab = new URLSearchParams(query).get("tab");
  if (!tab) return true;
  return Boolean(section.children?.find((c) => c.tab === tab)?.ready);
}

/** `href` when the route exists, otherwise `undefined` so the caller renders inert. */
export function hrefIfReady(href) {
  return isRouteReady(href) ? href : undefined;
}

/**
 * Narrows a caller-supplied redirect target to an in-app path, or null.
 *
 * `?next=` is attacker-controllable: anyone can send a staff member a link to
 * our own login page carrying `next=https://evil.example`, and handing that
 * straight to `router.replace` would bounce them off-site the moment they
 * authenticate. That is a textbook open redirect, and a convincing one, because
 * the sign-in genuinely did succeed on the real domain.
 *
 * Rejected: absolute URLs, protocol-relative `//host` (which navigates off-site
 * despite starting with a slash), and anything with a scheme.
 */
export function safeInternalPath(value) {
  if (typeof value !== "string" || value.length === 0) return null;
  if (!value.startsWith("/")) return null;
  if (value.startsWith("//")) return null;
  /* Backslashes are normalised to forward slashes by some browsers, so `/\evil`
     can escape the origin too. */
  if (value.startsWith("/\\")) return null;
  return value;
}
