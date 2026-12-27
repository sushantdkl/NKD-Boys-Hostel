/* ==========================================================================
   CONSOLE NAVIGATION
   Mirrors the reference design's shape: a flat list of top-level entries,
   each optionally owning a set of children that expand inline. The count shown
   on a group row is its number of children.

   Every child maps to a TAB on its parent's module page, deep-linked with
   `?tab=<id>`. That keeps one route per module (fast, shared data derivation)
   while the sidebar still exposes every sub-view — exactly how the reference
   app behaves.

   `ready: false` renders disabled so the nav never links to a dead route.
   `permission` is the code required to open the module at all; the sidebar
   hides entries the viewer cannot use, and the page itself re-checks on the
   server. Hiding is courtesy, not security.

   READINESS IS A CLAIM ABOUT THE FILESYSTEM, NOT A ROADMAP. A module may only
   be marked `ready: true` once `app/admin/<module>/page.jsx` exists AND its core
   workflow is wired to the server. Phases 2-6 flip these on as each module
   lands; do not flip one ahead of its route.
   ========================================================================== */

export const navSections = [
  {
    name: "Dashboard",
    group: "Overview",
    href: "/admin",
    permission: "dashboard.view",
    icon: "fa-gauge-high",
    ready: true,
  },
  {
    name: "Rooms & Beds",
    group: "Operations",
    href: "/admin/rooms",
    permission: "rooms.room.view",
    icon: "fa-bed",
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
    icon: "fa-users",
    ready: true,
    children: [
      { name: "Residents", tab: "residents", ready: true },
      { name: "Short-stay Guests", tab: "guests", ready: true },
      { name: "Admissions", tab: "admissions", ready: true },
      { name: "Attendance & Leave", tab: "attendance", ready: true },
      { name: "Documents & KYC", tab: "kyc", ready: true },
    ],
  },
  {
    name: "Mess & Kitchen",
    group: "Operations",
    href: "/admin/mess",
    permission: "mess.plan.view",
    icon: "fa-utensils",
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
    icon: "fa-file-invoice-dollar",
    ready: true,
    children: [
      { name: "Pending Bills", tab: "pending", ready: true },
      { name: "Paid Bills", tab: "paid", ready: true },
      { name: "Payments", tab: "payments", ready: true },
      { name: "Expenses", tab: "expenses", ready: true },
      { name: "Tax & Billing Settings", tab: "tax", ready: true },
    ],
  },
  {
    name: "Accounts",
    group: "Finance",
    href: "/admin/accounts",
    permission: "accounts.ledger.view",
    icon: "fa-scale-balanced",
    ready: true,
    children: [
      { name: "Ledger Overview", tab: "overview", ready: true },
      { name: "Credit", tab: "credit", ready: true },
      { name: "Debit", tab: "debit", ready: true },
      { name: "Vendors", tab: "vendors", ready: true },
      { name: "Overdue Ageing", tab: "overdue", ready: true },
    ],
  },
  {
    name: "Housekeeping",
    group: "Operations",
    href: "/admin/housekeeping",
    permission: "housekeeping.task.view",
    icon: "fa-broom",
    ready: true,
    children: [
      { name: "Cleaning Tasks", tab: "tasks", ready: true },
      { name: "Maintenance", tab: "maintenance", ready: true },
      { name: "Daily Report", tab: "report", ready: true },
    ],
  },
  {
    name: "Laundry",
    group: "Operations",
    href: "/admin/laundry",
    permission: "laundry.order.view",
    icon: "fa-shirt",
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
    icon: "fa-boxes-stacked",
    ready: true,
    children: [
      { name: "Stock Management", tab: "stock", ready: true },
      { name: "Furniture & Assets", tab: "furniture", ready: true },
      { name: "Suppliers", tab: "suppliers", ready: true },
      { name: "Purchase Orders", tab: "orders", ready: true },
    ],
  },
  {
    name: "Staff Management",
    group: "Organisation",
    href: "/admin/staff",
    permission: "staff.record.view",
    icon: "fa-user-tie",
    ready: true,
    children: [
      { name: "Employee Records", tab: "records", ready: true },
      { name: "Shift Schedules", tab: "schedules", ready: true },
      { name: "Payroll", tab: "payroll", ready: true },
      { name: "Attendance & Leave", tab: "attendance", ready: true },
    ],
  },
  {
    name: "Notices & Complaints",
    group: "Organisation",
    href: "/admin/notices",
    permission: "notices.notice.view",
    icon: "fa-bullhorn",
    ready: true,
    children: [
      { name: "Complaints", tab: "complaints", ready: true },
      { name: "Notice Board", tab: "notices", ready: false },
      { name: "Visitor Log", tab: "visitors", ready: false },
    ],
  },
  {
    name: "User Management",
    group: "Administration",
    href: "/admin/users",
    permission: "users.user.view",
    icon: "fa-shield-halved",
    ready: true,
    children: [
      { name: "User Accounts", tab: "users", ready: true },
      { name: "Roles & Permissions", tab: "roles", ready: true },
      { name: "Active Sessions", tab: "sessions", ready: true },
      { name: "Audit & Security", tab: "audit", ready: true },
    ],
  },
  {
    name: "Reports & Analytics",
    group: "Administration",
    href: "/admin/reports",
    permission: "reports.report.view",
    icon: "fa-chart-column",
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
    icon: "fa-gear",
    ready: true,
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
  return (section?.children || []).map((c) => ({ id: c.tab, label: c.name, ready: c.ready }));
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
