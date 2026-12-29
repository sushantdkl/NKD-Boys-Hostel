// Sample assignment intervals at the end of each UTC day. Capacity history
// is unavailable, so these are distinct occupied beds, never historical rates.
export function occupiedHistory(assignments, today) {
  const end = Date.parse(today + "T00:00:00Z") + 86400000;
  return Array.from({ length: 8 }, (_, index) => {
    const cutoff = end - (7 - index) * 7 * 86400000;
    const ids = new Set();
    for (const assignment of assignments) {
      if (assignment.assignedFrom < cutoff && (!assignment.releasedAt || assignment.releasedAt >= cutoff)) {
        ids.add(assignment.bedId);
      }
    }
    return {
      label: new Date(cutoff - 1).toLocaleDateString("en-GB", { timeZone: "UTC", day: "numeric", month: "short" }),
      value: ids.size,
    };
  });
}
