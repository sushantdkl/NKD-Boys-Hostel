import { test } from "node:test";
import assert from "node:assert/strict";
import { occupiedHistory } from "./occupancy.js";

test("occupancy snapshots include each assigned bed once and respect releases", () => {
  const earlier = { bedId: "a", assignedFrom: new Date("2026-03-01"), releasedAt: new Date("2026-03-08") };
  const current = { bedId: "b", assignedFrom: new Date("2026-03-08"), releasedAt: null };
  const history = occupiedHistory([earlier, current, current], "2026-03-14");
  assert.deepEqual(
    history.map((p) => p.value),
    [0, 0, 0, 0, 0, 0, 1, 1],
  );
});
