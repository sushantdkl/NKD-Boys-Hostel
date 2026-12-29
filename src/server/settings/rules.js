/* Pure validation and export helpers for configuration. */

/** Returns an error message when a value does not fit its declared type. */
export function settingProblem(type, value) {
  switch (type) {
    case "BOOLEAN":
      return value === "true" || value === "false" ? null : "must be true or false";
    case "NUMBER":
      return /^-?\d{1,12}(\.\d{1,6})?$/.test(value) ? null : "must be a number";
    case "DECIMAL":
      return /^-?\d{1,12}(\.\d{1,4})?$/.test(value) ? null : "must be a decimal number";
    case "DATE": {
      const parsed = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(value + "T00:00:00Z") : null;
      return parsed && !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value) ? null : "must be a date (YYYY-MM-DD)";
    }
    case "JSON":
      try { JSON.parse(value); return null; } catch { return "must be valid JSON"; }
    default:
      return null;
  }
}

export function isTimeZone(value) {
  if (!value) return false;
  try { new Intl.DateTimeFormat("en", { timeZone: value }); return true; } catch { return false; }
}

/** Quotes a CSV cell and neutralises spreadsheet formulas. */
export function csvCell(value) {
  let text = value == null ? "" : value instanceof Date ? value.toISOString() : String(value);
  if (/^[\s]*[=+\-@]|^[\t\r]/.test(text)) text = "'" + text;
  return `"${text.replace(/"/g, '""')}"`;
}

export function toCsv(header, rows) {
  return "﻿" + [header, ...rows].map(row => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
