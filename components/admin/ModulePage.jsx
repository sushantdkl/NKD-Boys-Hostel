import React from "react";
import { navSections, tabsFor } from "@/lib/nav";
import { NoAccess, PageHeader, TabStrip } from "@/components/admin/ui";

/* ==========================================================================
   MODULE PAGE SHELL

   Every console module is one route with deep-linked tabs, and before this
   existed all thirteen of them re-declared the same header/tab/no-access
   plumbing by hand. They drifted, predictably: some had subtitles, some had
   none, the tab strip sat at a different distance from the title on each page,
   and the denied state was a bare title with a card under it.

   Now a module page states only what is actually specific to it — its href,
   its blurb, its actions, which tab is open — and everything structural is
   derived from the nav: the eyebrow is the module's group, the title and icon
   are the module's own, and the tab strip is `tabsFor(href)`. A module cannot
   present itself as something the sidebar disagrees with.

   `denied` renders the same header with an explanation beneath it, so a viewer
   without the permission still knows where they are. The server has already
   refused the data by then; this is only the human-readable half.
   ========================================================================== */

export default function ModulePage({
  href,
  title,
  subtitle,
  meta,
  actions,
  active,
  denied = false,
  permission,
  children,
}) {
  const section = navSections.find((s) => s.href === href);
  const name = title || section?.name || "Module";
  const tabs = denied ? [] : tabsFor(href);

  return (
    <>
      <PageHeader eyebrow={section?.group} icon={section?.icon} title={name} subtitle={denied ? undefined : subtitle} meta={denied ? undefined : meta}>
        {denied ? null : actions}
      </PageHeader>

      {denied ? (
        <NoAccess module={name} permission={permission ?? section?.permission} />
      ) : (
        <>
          {tabs.length > 0 && (
            <div className="adm-tabbar no-print">
              <TabStrip tabs={tabs} active={active} basePath={href} />
            </div>
          )}
          <div className={tabs.length > 0 ? "mt-4" : ""}>{children}</div>
        </>
      )}
    </>
  );
}
