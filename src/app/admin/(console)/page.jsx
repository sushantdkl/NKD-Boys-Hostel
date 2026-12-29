import { can, getSession } from "@/server/auth";
import { redirect } from "next/navigation";
import { NoAccess } from "@/components/admin/ui";
import { StatCard } from "@/components/admin/core/Metrics";
import Link from "next/link";
import { ArrowUpRight, ChevronRight } from "lucide-react";
import { PageHeader, SectionTitle } from "@/components/admin/core/Heading";
import { ChartLegend, Donut, HBarChart } from "@/components/admin/charts";
import { dashboard } from "@/server/dashboard";
import { money, pct } from "@/lib/format";

export const metadata = { title: "Operations" };

export default async function AdminDashboard() {
  const session = await getSession();
  if (!session) redirect("/admin/login?expired=1");
  if (session.user.mustChangePassword) redirect("/admin/change-password");
  if (!(await can("dashboard.view"))) {
    if (await can("notices.visitor.view")) redirect("/admin/notices?tab=visitors");
    return <NoAccess module="Operations" />;
  }
  const data = await dashboard();
  const { summary, tasks, activity, residents, floors, conditions } = data;
  const metrics = [
    [
      "Occupancy",
      summary.sellableBeds ? pct(summary.occupancyRate, 1) : "—",
      `${summary.occupiedBeds} occupied of ${summary.sellableBeds} sellable beds`,
      data.rooms && "/admin/rooms",
    ],
    [
      "Available now",
      data.ready,
      `${summary.dirtyBeds} need cleaning · ${summary.offlineBeds} offline`,
      data.rooms && "/admin/rooms?tab=bed-map",
    ],
    residents && [
      "Active residents",
      residents.LONG_STAY ?? 0,
      `${residents.SHORT_STAY_GUEST ?? 0} short-stay guests`,
      "/admin/residents",
    ],
    data.rent && ["Monthly rent", money(data.rent), "Contracted on open stays", "/admin/billing"],
    data.outstanding && [
      "Outstanding",
      money(data.outstanding, { exact: true }),
      `${data.openInvoices} open invoices`,
      "/admin/billing?tab=pending",
    ],
  ].filter(Boolean);
  return (
    <>
      <PageHeader
        title="Operations"
        subtitle={`${summary.totalRooms} rooms · ${summary.totalBeds} beds · ${new Date().toLocaleDateString("en-GB", { dateStyle: "long", timeZone: "Asia/Kathmandu" })}`}
      >
        {data.rooms && (
          <Link
            href="/admin/rooms?tab=checkin"
            className="inline-flex items-center gap-2 rounded-lg bg-brand px-4 py-2 font-medium text-brand-ink hover:bg-brand-hover"
          >
            Check-in / out <ArrowUpRight size={16} />
          </Link>
        )}
      </PageHeader>
      <div className="dashboard-kpis grid grid-cols-2 gap-3 md:grid-cols-[repeat(auto-fit,minmax(165px,1fr))]">
        {metrics.map(([label, value, hint, href]) => (
          <StatCard key={label} label={label} value={value} sub={hint} href={href || undefined} />
        ))}
      </div>
      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <section className="panel">
          <SectionTitle title="Floor occupancy" subtitle="Occupied beds / sellable beds" />
          {floors.length ? (
            <HBarChart title="Occupied beds" bars={floors} />
          ) : (
            <p className="text-muted">Add rooms and beds to see floor occupancy.</p>
          )}
        </section>
        <section className="panel">
          <SectionTitle title="Bed condition" subtitle="Current service status across all rooms" />
          {conditions.length ? (
            <div className="flex flex-col items-center gap-5 sm:flex-row">
              <Donut
                title="Bed condition"
                segments={conditions}
                centerValue={summary.totalBeds}
                centerLabel="beds"
              />
              <ChartLegend segments={conditions} />
            </div>
          ) : (
            <p className="text-muted">No bed records yet.</p>
          )}
        </section>
        {tasks.length > 0 && (
          <section className="panel">
            <SectionTitle title="Work queue" subtitle="Open items by team" />
            <div className="divide-y divide-line">
              {tasks.map((task) => (
                <Link className="flex items-center gap-3 py-3 hover:text-brand" key={task.href} href={task.href}>
                  <span>{task.title}</span>
                  <span
                    className={`ml-auto rounded-md px-2 py-0.5 font-semibold ${task.count ? "bg-warn-soft text-warn" : "text-muted"}`}
                  >
                    {task.count || "Clear"}
                  </span>
                  <ChevronRight size={15} className="text-muted" />
                </Link>
              ))}
            </div>
          </section>
        )}
        {activity && (
          <section className="panel">
            <SectionTitle title="Recent activity">
              <Link href="/admin/users?tab=audit" className="font-medium text-brand hover:underline">
                View audit log
              </Link>
            </SectionTitle>
            {activity.length ? (
              <ul className="divide-y divide-line">
                {activity.map((event) => (
                  <li key={event.id} className="flex items-start justify-between gap-4 py-2.5">
                    <span>{event.summary}</span>
                    <time className="shrink-0 text-caption text-muted" dateTime={event.createdAt.toISOString()}>
                      {event.createdAt.toLocaleString("en-GB", {
                        timeZone: "Asia/Kathmandu",
                        day: "numeric",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </time>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted">Recorded actions will appear here.</p>
            )}
          </section>
        )}
      </div>
    </>
  );
}
