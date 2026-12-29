import { test } from "node:test";
import assert from "node:assert/strict";
import { safeInternalPath, isRouteReady, hrefIfReady, navSections } from "./nav.js";

/* Run with: npm test */

test("safeInternalPath allows ordinary in-app paths", () => {
  assert.equal(safeInternalPath("/admin"), "/admin");
  assert.equal(safeInternalPath("/admin/rooms?tab=types"), "/admin/rooms?tab=types");
  assert.equal(safeInternalPath("/admin/residents?tab=residents&resident=abc"), "/admin/residents?tab=residents&resident=abc");
});

test("safeInternalPath refuses anything that leaves the origin", () => {
  // The open redirect this exists to prevent.
  assert.equal(safeInternalPath("https://evil.example/phish"), null);
  assert.equal(safeInternalPath("http://evil.example"), null);
  // Protocol-relative: starts with a slash but still goes off-site.
  assert.equal(safeInternalPath("//evil.example"), null);
  assert.equal(safeInternalPath("//evil.example/admin"), null);
  // Backslash variant some browsers normalise to "//".
  assert.equal(safeInternalPath("/\\evil.example"), null);
  // Schemes.
  assert.equal(safeInternalPath("javascript:alert(1)"), null);
  assert.equal(safeInternalPath("data:text/html,<script>"), null);
});

test("safeInternalPath refuses empty and non-string input", () => {
  assert.equal(safeInternalPath(""), null);
  assert.equal(safeInternalPath(null), null);
  assert.equal(safeInternalPath(undefined), null);
  assert.equal(safeInternalPath(42), null);
  assert.equal(safeInternalPath({}), null);
});

test("route readiness agrees with the nav's own flags, for every module", () => {
  /* Asserted against the nav itself rather than a hard-coded list of modules,
     so this keeps testing the real contract as later phases turn modules on
     instead of going stale and needing an edit every time. */
  for (const section of navSections) {
    assert.equal(
      isRouteReady(section.href),
      section.ready,
      `${section.href}: isRouteReady disagrees with ready:${section.ready}`
    );

    for (const child of section.children ?? []) {
      const href = `${section.href}?tab=${child.tab}`;
      assert.equal(
        isRouteReady(href),
        Boolean(section.ready && child.ready),
        `${href}: a tab is only reachable when both it and its module are ready`
      );
    }
  }
});

test("route readiness refuses anything outside the nav", () => {
  assert.equal(isRouteReady("/nope"), false);
  assert.equal(isRouteReady("/admin/does-not-exist"), false);
  assert.equal(isRouteReady(""), false);
  assert.equal(isRouteReady(null), false);
  // Standalone routes that exist outside the module nav.
  assert.equal(isRouteReady("/"), true);
  assert.equal(isRouteReady("/admin/login"), true);
});

test("hrefIfReady mirrors readiness so controls render inert when unbuilt", () => {
  for (const section of navSections) {
    assert.equal(
      hrefIfReady(section.href),
      section.ready ? section.href : undefined,
      `${section.href}: hrefIfReady should ${section.ready ? "pass the href through" : "return undefined"}`
    );
  }
});

test("every nav module declares a permission gate", () => {
  const ungated = navSections.filter((section) => !section.permission);
  assert.deepEqual(ungated.map((s) => s.href), [], "a module without a permission would be visible to everyone");
});

test("a nav entry is never marked ready without a href", () => {
  for (const section of navSections) {
    if (section.ready) assert.ok(section.href, `${section.name} is ready but has no href`);
  }
});

test("restricted tabs carry the same permission into the server tab list and search", async () => {
  const {tabsFor, navChildren} = await import("./nav.js");
  const {PERMISSION_CODES} = await import("../server/permissions.js");
  for (const child of navChildren.filter(item => item.permission)) {
    const [path] = child.href.split("?");
    assert.ok(PERMISSION_CODES.includes(child.permission));
    assert.equal(tabsFor(path).find(tab => tab.id === child.tab).permission, child.permission);
  }
});
