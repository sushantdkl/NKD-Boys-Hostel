import {
  ResponsiveContainer,
  BarChart,
  Bar,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  LineChart,
  Line,
  PieChart,
  Pie,
} from "recharts";
import { color, formatValue, type PlotProps } from "../charts";

export default function Plot({ data, kind, money, title, size, thickness = 18 }: PlotProps) {
  const rows = data.map((point) => (kind === "ring" ? { ...point, fill: color(point.tone) } : point));
  const capacity = rows.some((row) => row.capacity != null);
  const height = kind === "bars" ? Math.max(116, rows.length * 38) : (size ?? 194);
  const axis = { tickLine: false, axisLine: false, tick: { fill: "var(--muted)", fontSize: 12 } };
  const tooltip = (
    <Tooltip
      isAnimationActive={false}
      cursor={{ fill: "var(--surface-2)" }}
      contentStyle={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 8 }}
      wrapperStyle={{ zIndex: 5 }}
      itemStyle={{ color: "var(--ink)" }}
      formatter={(value) => formatValue(Number(value), money)}
    />
  );
  return (
    <figure className="relative" aria-label={title}>
      <ResponsiveContainer width="100%" height={height} minWidth={0}>
        {kind === "ring" ? (
          <PieChart>
            <Pie
              data={rows}
              nameKey="label"
              dataKey="value"
              outerRadius="98%"
              innerRadius={Math.max(1, (size ?? 156) * 0.49 - thickness)}
              stroke="var(--surface)"
              strokeWidth={2}
              isAnimationActive={false}
            />
            {tooltip}
          </PieChart>
        ) : kind === "bars" ? (
          <BarChart
            layout="vertical"
            data={rows}
            margin={{ left: 0, right: money ? 86 : 55 }}
            barGap="-100%"
            barCategoryGap="32%"
          >
            <XAxis
              type="number"
              hide
              domain={[0, Math.max(1, ...rows.map((row) => Math.max(row.value, row.capacity ?? 0)))]}
            />
            <YAxis type="category" dataKey="label" width={110} interval={0} {...axis} />
            {capacity && (
              <Bar
                name="Sellable"
                dataKey="capacity"
                radius={3}
                fill="var(--surface-3)"
                isAnimationActive={false}
              />
            )}
            <Bar
              fill="var(--plot-primary)"
              name={title}
              dataKey="value"
              radius={3}
              isAnimationActive={false}
            ></Bar>
            {tooltip}
          </BarChart>
        ) : (
          <LineChart data={rows} margin={{ right: 16, top: 10 }}>
            <CartesianGrid vertical={false} stroke="var(--line)" />
            <XAxis dataKey="label" minTickGap={18} {...axis} />
            <YAxis
              width={52}
              allowDecimals={!!money}
              tickFormatter={(v) => Number(v).toLocaleString("en-IN", { notation: "compact" })}
              {...axis}
            />
            <Line
              name={title}
              dataKey="value"
              stroke={color()}
              strokeWidth={2}
              dot={{ r: 3 }}
              isAnimationActive={false}
            />
            {tooltip}
          </LineChart>
        )}
      </ResponsiveContainer>
      {kind === "bars" && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 flex flex-col text-right text-caption"
          style={{ height }}
        >
          {rows.map((row) => (
            <div key={row.label} className="flex flex-1 items-center justify-end">
              {capacity
                ? row.value + " / " + row.capacity
                : row.value.toLocaleString("en-IN", {
                    notation: money ? "compact" : "standard",
                    maximumFractionDigits: 1,
                  })}
            </div>
          ))}
        </div>
      )}
      <figcaption className="sr-only">
        {title}.{" "}
        {rows
          .map((p) => p.label + " " + formatValue(p.value, money) + (capacity ? " of " + p.capacity : ""))
          .join(", ")}
      </figcaption>
      {money && kind !== "ring" && <p className="text-right text-caption text-muted">Amounts in NPR</p>}
    </figure>
  );
}
