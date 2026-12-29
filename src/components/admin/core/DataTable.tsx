"use client";
import { useMemo, useState, type ReactNode } from "react";
import { Button, SearchInput, EmptyState, cx } from "./Controls";
import { Glyph } from "../Glyph";

type Sort = { key: string; dir: "asc" | "desc" };
export type Column<Row> = {
  key: string;
  label: string;
  width?: number | string;
  align?: "left" | "right" | "center";
  className?: string;
  sortable?: boolean;
  searchable?: boolean;
  sortValue?: (row: Row) => unknown;
  render?: (row: Row) => ReactNode;
};
type Props<Row> = {
  columns: Column<Row>[];
  rows: Row[];
  keyField?: string;
  pageSize?: number;
  initialSort?: Sort;
  empty?: ReactNode;
  onRowClick?: (row: Row) => void;
  className?: string;
  dense?: boolean;
  striped?: boolean;
  title?: string;
  actions?: ReactNode;
  searchable?: boolean;
  searchKeys?: string[];
  searchPlaceholder?: string;
  exportable?: boolean;
  showPageSize?: boolean;
};

export function DataTable<Row extends Record<string, unknown>>({
  columns = [],
  rows = [],
  keyField = "id",
  pageSize: initialPageSize = 10,
  initialSort,
  empty,
  onRowClick,
  className = "",
  dense = false,
  striped = false,
  title,
  actions,
  searchable = false,
  searchKeys,
  searchPlaceholder = "Search…",
  exportable = false,
  showPageSize = false,
}: Props<Row>) {
  const [sort, setSort] = useState<Sort | null>(initialSort || null);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(initialPageSize);
  const [query, setQuery] = useState("");

  const keys = useMemo(
    () => searchKeys || columns.filter((c) => !c.render || c.searchable).map((c) => c.key),
    [searchKeys, columns],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) =>
      keys.some((k) => {
        const v = row[k];
        return v != null && String(v).toLowerCase().includes(q);
      }),
    );
  }, [rows, query, keys]);

  const sorted = useMemo(() => {
    if (!sort) return filtered;
    const col = columns.find((c) => c.key === sort.key);
    const get = col?.sortValue || ((r: Row) => r[sort.key]);
    return [...filtered].sort((a, b) => {
      const av = get(a);
      const bv = get(b);
      if (av == null) return bv == null ? 0 : 1;
      if (bv == null) return -1;
      const res =
        typeof av === "number" && typeof bv === "number" ? av - bv : String(av).localeCompare(String(bv));
      return sort.dir === "desc" ? -res : res;
    });
  }, [filtered, sort, columns]);

  const pages = pageSize ? Math.max(1, Math.ceil(sorted.length / pageSize)) : 1;
  const safePage = Math.min(page, pages - 1);
  const view = pageSize ? sorted.slice(safePage * pageSize, safePage * pageSize + pageSize) : sorted;

  function toggleSort(key: string) {
    setSort((prev) =>
      prev?.key === key ? { key, dir: prev.dir === "asc" ? "desc" : "asc" } : { key, dir: "asc" },
    );
    setPage(0);
  }

  /* CSV from each column's sortValue or raw field, so the file carries data
     rather than rendered markup. */
  function exportCsv() {
    const head = columns.map((c) => `"${String(c.label).replace(/"/g, '""')}"`).join(",");
    const body = sorted
      .map((row) =>
        columns
          .map((c) => {
            const raw = c.sortValue ? c.sortValue(row) : row[c.key];
            return `"${String(raw ?? "").replace(/"/g, '""')}"`;
          })
          .join(","),
      )
      .join("\n");
    const blob = new Blob([`${head}\n${body}`], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(title || "export").toLowerCase().replace(/[^a-z0-9]+/g, "-")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const chrome = title || actions || searchable || exportable;

  return (
    <div className={cx("overflow-hidden rounded-xl border border-line bg-surface", className)}>
      {chrome && (
        <div className="flex flex-col gap-3 border-b border-line px-4 py-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          {title && <h3 className="max-w-full text-section font-semibold text-ink">{title}</h3>}
          <div className="flex min-w-0 flex-1 flex-wrap items-center justify-end gap-2">
            {searchable && (
              <SearchInput
                value={query}
                onChange={(v) => {
                  setQuery(v);
                  setPage(0);
                }}
                placeholder={searchPlaceholder}
                className="max-w-xs"
              />
            )}
            {exportable && (
              <Button size="sm" variant="outline" icon="glyph-Download" onClick={exportCsv}>
                Export
              </Button>
            )}
            {actions}
          </div>
        </div>
      )}

      {!rows.length ? (
        empty || <EmptyState />
      ) : !sorted.length ? (
        <EmptyState icon="glyph-Search" title="No matches" hint={`Nothing matches “${query}”.`} />
      ) : (
        <>
          <div className="thin-scroll overflow-x-auto">
            <table
              aria-label={typeof title === "string" ? title : undefined}
              className="adm-table"
              data-striped={striped ? "true" : "false"}
            >
              <thead>
                <tr>
                  {columns.map((col) => (
                    <th
                      key={col.key}
                      data-sortable={(col.sortable ?? Boolean(col.sortValue)) ? "true" : undefined}
                      scope="col"
                      aria-sort={
                        sort?.key === col.key ? (sort.dir === "asc" ? "ascending" : "descending") : undefined
                      }
                      style={col.width ? { width: col.width } : undefined}
                      className={
                        col.align === "right" ? "text-right" : col.align === "center" ? "text-center" : undefined
                      }
                    >
                      {(col.sortable ?? Boolean(col.sortValue)) ? (
                        <button
                          type="button"
                          className="inline-flex items-center gap-1.5"
                          onClick={() => toggleSort(col.key)}
                        >
                          {col.label}
                          <Glyph
                            className={cx(
                              "text-caption transition",
                              sort?.key === col.key
                                ? sort.dir === "asc"
                                  ? "glyph-ArrowUp text-ink"
                                  : "glyph-ArrowDown text-ink"
                                : "glyph-ArrowUpDown opacity-30",
                            )}
                          />
                        </button>
                      ) : (
                        col.label
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {view.map((row, index) => (
                  <tr
                    key={String(row[keyField] ?? safePage * pageSize + index)}
                    tabIndex={onRowClick ? 0 : undefined}
                    onKeyDown={(e) => {
                      if (onRowClick && e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
                        e.preventDefault();
                        onRowClick(row);
                      }
                    }}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                    className={onRowClick ? "cursor-pointer" : undefined}
                  >
                    {columns.map((col) => (
                      <td
                        key={col.key}
                        className={cx(
                          col.align === "right" && "text-right",
                          col.align === "center" && "text-center",
                          dense && "!py-2",
                          col.className,
                        )}
                      >
                        {col.render ? col.render(row) : String(row[col.key] ?? "—")}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {(pages > 1 || showPageSize) && (
            <div className="flex flex-col gap-2.5 border-t border-line px-4 py-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <p className="tnum text-xs text-muted">
                  {safePage * pageSize + 1}–{Math.min(sorted.length, (safePage + 1) * pageSize)} of {sorted.length}
                </p>
                {showPageSize && (
                  <label className="flex items-center gap-1.5 text-xs text-muted">
                    Rows
                    <select
                      value={pageSize}
                      onChange={(e) => {
                        setPageSize(Number(e.target.value));
                        setPage(0);
                      }}
                      className="rounded-md border border-line bg-surface px-1.5 py-0.5 text-xs font-semibold text-ink outline-none"
                    >
                      {[10, 25, 50, 100].map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
              {pages > 1 && (
                <div className="flex items-center gap-1">
                  <Button
                    size="sm"
                    variant="outline"
                    icon="glyph-ChevronLeft"
                    disabled={safePage === 0}
                    onClick={() => setPage(safePage - 1)}
                    aria-label="Previous page"
                  />
                  <span className="tnum px-2 text-xs font-semibold text-ink">
                    {safePage + 1} / {pages}
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    icon="glyph-ChevronRight"
                    disabled={safePage >= pages - 1}
                    onClick={() => setPage(safePage + 1)}
                    aria-label="Next page"
                  />
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
