import { getSession, sessionHas } from "@/server/auth";
import React from "react";
import { navSections, tabsFor } from "@/lib/nav";
import { PageHeader } from "./core/Heading";
import { NoAccess, TabStrip } from "@/components/admin/ui";

export default async function ModulePage({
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
  const session = await getSession();
  const permitted = (tab) => !tab.permission || sessionHas(session, tab.permission);
  const all = tabsFor(href);
  const tabs = denied ? [] : all.filter((tab) => tab.ready && permitted(tab));
  const restricted = all.find((tab) => tab.id === active && !permitted(tab));

  return (
    <>
      <PageHeader title={name} subtitle={denied ? undefined : subtitle} meta={denied ? undefined : meta}>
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
          <div className={tabs.length > 0 ? "mt-4" : ""}>
            {restricted ? <NoAccess module={restricted.label} permission={restricted.permission} /> : children}
          </div>
        </>
      )}
    </>
  );
}
