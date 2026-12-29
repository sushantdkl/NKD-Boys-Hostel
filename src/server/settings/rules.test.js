import test from "node:test";
import assert from "node:assert/strict";
import { csvCell, isTimeZone, settingProblem, toCsv } from "./rules.js";

test("setting values must match their declared type", () => {
  assert.equal(settingProblem("BOOLEAN", "true"), null);
  assert.ok(settingProblem("BOOLEAN", "yes"));
  assert.equal(settingProblem("DECIMAL", "15.00"), null);
  assert.ok(settingProblem("DECIMAL", "1e3"));
  assert.ok(settingProblem("NUMBER", ""));
  assert.equal(settingProblem("DATE", "2028-02-29"), null);
  assert.ok(settingProblem("DATE", "2027-02-29"));
  assert.ok(settingProblem("JSON", "[1,"));
  assert.equal(settingProblem("STRING", "नेपाल"), null);
});

test("time zones are validated", () => {
  assert.ok(isTimeZone("Asia/Kathmandu"));
  assert.ok(!isTimeZone("Mars/Olympus"));
});

test("CSV export escapes quotes and formulas", () => {
  assert.equal(csvCell('a"b'), '"a""b"');
  assert.equal(csvCell("=SUM(A1)"), `"'=SUM(A1)"`);
  assert.equal(csvCell(null), '""');
  assert.ok(toCsv(["k"], [["नेपाल"]]).includes('"नेपाल"'));
});
