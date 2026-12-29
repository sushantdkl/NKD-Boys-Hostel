import { HBarChart, Trend, type Point } from "../charts";

type Row = Record<string, string | number | null>;
const series: Record<string, [string, string, string?]> = {
  admissions: ["Admissions", "admissionDate"],
  checkouts: ["Departures", "checkoutDate"],
  collections: ["Invoiced revenue", "issueDate", "grandTotal"],
  payments: ["Completed collections", "paidAt", "amount"],
  expenses: ["Approved and paid expenses", "expenseDate", "totalAmount"],
};

export function ReportChart({ report, rows, history }: { report: string; rows: Row[]; history?: Point[] }) {
  if (report === "occupancy" && history?.some((p) => p.value)) {
    return (
      <section className="panel mt-4">
        <h3 className="mb-3 font-semibold">Occupied beds · weekly snapshots</h3>
        <Trend title="Occupied beds" data={history} />
      </section>
    );
  }
  if (!rows.length) return null;
  const category =
    report === "inventory" ? "category" : ["maintenance", "complaints"].includes(report) ? "status" : null;
  const definition = series[report];
  if (!category && !definition) return null;
  const [title, date, amount] = definition ?? [
    category === "category" ? "Stock items by category" : "Cases by status",
    "",
  ];
  const totals = new Map<string, number>();
  for (const row of rows) {
    if (report === "payments" && (row.status !== "COMPLETED" || row.direction !== "INBOUND")) continue;
    if (report === "expenses" && !["APPROVED", "PAID"].includes(String(row.status))) continue;
    const key = category ? String(row[category] ?? "Other").replaceAll("_", " ") : String(row[date]).slice(0, 7);
    if (!category && !/^\d{4}-\d{2}$/.test(key)) continue;
    const value = amount ? Math.round(Number(row[amount]) * 100) : 1;
    totals.set(key, (totals.get(key) ?? 0) + value);
  }
  if (totals.size < 2) return null;
  const data = [...totals]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([label, total]) => ({ label, value: amount ? total / 100 : total }));
  return (
    <section className="panel mt-4">
      <h3 className="mb-3 font-semibold">
        {title}
        {!category && " · months with records"}
      </h3>
      {category ? <HBarChart bars={data} title={title} /> : <Trend data={data} money={!!amount} title={title} />}
    </section>
  );
}
