import "./guard.mjs";
import { db } from "../../src/server/db/index.js";

/* ==========================================================================
   ATTENDANCE, LEAVE & MESS VERIFICATION

   Run with: npm run test:db
   ========================================================================== */

/* Dates are taken relative to NOW rather than hard-coded. Fixed future dates
   made earlier versions of this probe assert against days the calendar quite
   correctly marks "future", and against subscriptions that had not started
   yet - the test was wrong, not the code. */
const DAY = 86400000;
const daysAgo = (n: number) => new Date(Date.now() - n * DAY);
const daysAhead = (n: number) => new Date(Date.now() + n * DAY);
const dayOnly = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));


let passed = 0;
let failed = 0;

function check(label: string, condition: boolean, detail = "") {
  if (condition) {
    console.log(`  ok    ${label}`);
    passed += 1;
  } else {
    console.log(`  FAIL  ${label}${detail ? `\n        ${detail}` : ""}`);
    failed += 1;
  }
}

async function main() {
  console.log("Verifying attendance, leave and mess.\n");

  const { recordEvent, correctEvent, requestLeave, decideLeave, recordLeaveReturn, cancelLeave, markOverdueLeave, recordBulkEvents } =
    await import("../../src/server/attendance/mutations.js");
  const { foldState, getAttendanceBoard, getAttendanceSummary, getResidentAttendance, listLeaveRequests, getMonthCalendar } =
    await import("../../src/server/attendance/queries.js");
  const { getMealCounts, subscribeResident, changeSubscription, upsertMenu, recordServed, getMessSummary } =
    await import("../../src/server/mess/queries.js");

  const admin = await db.user.findFirstOrThrow({ include: { role: true } });
  const hostel = await db.hostel.findFirstOrThrow();
  const plan = await db.mealPlan.findFirstOrThrow({ where: { code: "FULL" } });
  const session = {
    sessionId: "probe",
    user: { id: admin.id, fullName: admin.fullName, organizationId: admin.organizationId, role: admin.role },
    isSuperAdmin: true,
    permissions: new Set<string>(),
  } as never;

  const resident = await db.resident.create({
    data: { code: "ATT-P1", fullName: "Att Probe One", phone: "+9779813000001", status: "ACTIVE" },
  });
  await db.stay.create({
    data: {
      code: "ATT-STY-1", residentId: resident.id, hostelId: hostel.id, status: "ACTIVE",
      admissionDate: new Date("2026-08-01"), monthlyRent: "12000.00",
    },
  });

  // ======================================================================
  console.log("EVENTS ARE APPEND-ONLY");
  const inEvent = await recordEvent(
    { residentId: resident.id, type: "IN", occurredAt: daysAgo(6), source: "MANUAL" } as never,
    session
  );
  check("an IN event is recorded", inEvent.type === "IN");

  let updated = false;
  try {
    await db.attendanceEvent.update({ where: { id: inEvent.id }, data: { type: "OUT" } });
    updated = true;
  } catch (error) {
    check("the database refuses to rewrite an event", true, (error as Error).message.split("\n")[0].slice(0, 70));
  }
  if (updated) check("the database refuses to rewrite an event", false, "IT WAS ALLOWED");

  await recordEvent(
    { residentId: resident.id, type: "OUT", occurredAt: daysAgo(5), source: "MANUAL" } as never,
    session
  );
  let detail = await getResidentAttendance(resident.id);
  check("state folds to the most recent event", detail!.state.state === "OUT", detail!.state.state);
  check("both events are retained", detail!.events.length === 2, `${detail!.events.length}`);

  // ======================================================================
  console.log("\nCORRECTIONS SUPERSEDE, NEVER ERASE");
  await correctEvent(
    {
      residentId: resident.id,
      correctsId: inEvent.id,
      occurredAt: daysAgo(6),
      remarks: "Att Probe: scanned late, actually arrived at 07:30.",
    } as never,
    session
  );

  detail = await getResidentAttendance(resident.id);
  const original = detail!.events.find((e) => e.id === inEvent.id);
  check("the original reading is still on file", Boolean(original), "it vanished");
  check("and is marked superseded", original!.isSuperseded === true);
  check("the correction is recorded as its own event", detail!.events.some((e) => e.type === "MANUAL_CORRECTION"));
  check("the fold ignores superseded readings", detail!.state.state === "OUT", detail!.state.state);

  let doubleCorrected = false;
  try {
    await correctEvent(
      { residentId: resident.id, correctsId: inEvent.id, occurredAt: new Date(), remarks: "Att Probe second attempt" } as never,
      session
    );
    doubleCorrected = true;
  } catch (error) {
    check("a reading cannot be corrected twice", true, (error as Error).message.slice(0, 70));
  }
  if (doubleCorrected) check("a reading cannot be corrected twice", false, "IT WAS ALLOWED");

  // ======================================================================
  console.log("\nBOARD AND SUMMARY");
  const board = await getAttendanceBoard({});
  const row = board.find((r) => r.id === resident.id);
  check("the resident appears on the board", Boolean(row));
  check("their state matches the fold", row!.state === "OUT", row!.state);

  const summary = await getAttendanceSummary({});
  check(
    "the summary counts add up to the board",
    summary.in + summary.out + summary.onLeave + summary.unknown === summary.total,
    `${summary.in}+${summary.out}+${summary.onLeave}+${summary.unknown} vs ${summary.total}`
  );

  // ======================================================================
  console.log("\nLEAVE");
  const leave = await requestLeave(
    {
      residentId: resident.id,
      fromDate: dayOnly(daysAgo(4)),
      toDate: dayOnly(daysAgo(2)),
      reason: "Att Probe: family wedding in Pokhara.",
    } as never,
    session
  );
  check("leave is numbered and starts as REQUESTED", /^NKD-LV-/.test(leave.code) && leave.status === "REQUESTED", leave.code);

  let clashed = false;
  try {
    await requestLeave(
      {
        residentId: resident.id,
        fromDate: dayOnly(daysAgo(3)),
        toDate: dayOnly(daysAhead(1)),
        reason: "Att Probe overlapping request",
      } as never,
      session
    );
    clashed = true;
  } catch (error) {
    check("overlapping leave is refused", true, (error as Error).message.slice(0, 80));
  }
  if (clashed) check("overlapping leave is refused", false, "IT WAS ALLOWED");

  const approved = await decideLeave({ leaveRequestId: leave.id, decision: "APPROVED" } as never, session);
  check("approving moves it out of REQUESTED", approved.status !== "REQUESTED", approved.status);

  let redecided = false;
  try {
    await decideLeave({ leaveRequestId: leave.id, decision: "REJECTED" } as never, session);
    redecided = true;
  } catch (error) {
    check("a decided leave cannot be decided again", true, (error as Error).message.slice(0, 70));
  }
  if (redecided) check("a decided leave cannot be decided again", false, "IT WAS ALLOWED");

  const returned = await recordLeaveReturn(
    { leaveRequestId: leave.id, returnedAt: daysAgo(2) } as never,
    session
  );
  check("recording a return completes the leave", returned.status === "COMPLETED", returned.status);

  detail = await getResidentAttendance(resident.id);
  check("returning appends a LEAVE_ENDED event", detail!.events.some((e) => e.type === "LEAVE_ENDED"));
  check("and marks the resident back in", detail!.state.state === "IN", detail!.state.state);

  let reReturned = false;
  try {
    await recordLeaveReturn({ leaveRequestId: leave.id, returnedAt: new Date() } as never, session);
    reReturned = true;
  } catch (error) {
    check("a return cannot be recorded twice", true, (error as Error).message.slice(0, 70));
  }
  if (reReturned) check("a return cannot be recorded twice", false, "IT WAS ALLOWED");

  console.log("\nOVERDUE RETURN");
  const past = await requestLeave(
    {
      residentId: resident.id,
      fromDate: dayOnly(daysAgo(20)),
      toDate: dayOnly(daysAgo(18)),
      reason: "Att Probe: overdue return test.",
    } as never,
    session
  );
  await decideLeave({ leaveRequestId: past.id, decision: "APPROVED" } as never, session);
  const flagged = await markOverdueLeave(session);
  check("leave past its return date is flagged overdue", flagged >= 1, `${flagged} flagged`);

  const leaves = await listLeaveRequests({});
  const overdueRow = leaves.find((l) => l.id === past.id);
  check("the list surfaces the overdue indicator", overdueRow?.overdue === true, `overdue=${overdueRow?.overdue}`);
  check("and computes the leave length in days", overdueRow?.days === 3, `${overdueRow?.days} days`);

  // ======================================================================
  console.log("\nBULK ROLL CALL");
  const batch = { residentIds: [resident.id], type: "IN", occurredAt: daysAgo(1) };
  const [bulk, replay] = await Promise.all([recordBulkEvents(batch, session), recordBulkEvents(batch, session)]);
  check("a roll call marks everyone at once", bulk.count === 1, `${bulk.count}`);
  check("a concurrent retry returns the original batch", bulk.id === replay.id);
  const marks = await db.attendanceEvent.count({ where: { residentId: resident.id, occurredAt: batch.occurredAt } });
  check("the roll call appends exactly one event", marks === 1);
  const [changed] = await Promise.allSettled([recordBulkEvents({ ...batch, type: "OUT" }, session)]);
  check("the same batch cannot be rewritten", changed.status === "rejected" && changed.reason.code === "CONFLICT");

  const requested = { residentId: resident.id, fromDate: dayOnly(daysAhead(60)),
    toDate: dayOnly(daysAhead(62)), reason: "Concurrent visit test" };
  const races = await Promise.allSettled([requestLeave(requested, session), requestLeave(requested, session)]);
  const winner = races.find(result => result.status === "fulfilled");
  check("concurrent overlapping requests have one winner", Boolean(winner) &&
    races.some(result => result.status === "rejected" && result.reason.code === "RULE_VIOLATION"));
  if (winner?.status === "fulfilled") {
    const decision = { leaveRequestId: winner.value.id, decision: "APPROVED" };
    const decisions = await Promise.allSettled([decideLeave(decision, session), decideLeave(decision, session)]);
    check("concurrent approval has one winner", decisions.filter(result => result.status === "fulfilled").length === 1);
    await cancelLeave({ leaveRequestId: winner.value.id, reason: "Race check complete" }, session);
  }

  // ======================================================================
  console.log("\nMEAL COUNTS ARE DERIVED");
  await subscribeResident(
    { residentId: resident.id, mealPlanId: plan.id, startDate: dayOnly(daysAgo(30)) } as never,
    session
  );

  let counts = await getMealCounts({ date: daysAgo(1) });
  const breakfast = counts.counts.find((c) => c.mealType === "BREAKFAST")!;
  check("a subscriber is counted for breakfast", breakfast.subscribed >= 1, `${breakfast.subscribed}`);
  check("expected equals subscribed when nobody is away", breakfast.expected === breakfast.subscribed - breakfast.onLeave);

  const subscription = await db.mealSubscription.findFirstOrThrow({ where: { residentId: resident.id } });
  await changeSubscription({ subscriptionId: subscription.id, optOutBreakfast: true } as never, session);
  counts = await getMealCounts({ date: daysAgo(1) });
  const afterOptOut = counts.counts.find((c) => c.mealType === "BREAKFAST")!;
  check("opting out removes them from that sitting", afterOptOut.subscribed === breakfast.subscribed - 1,
    `${breakfast.subscribed} -> ${afterOptOut.subscribed}`);

  const lunchBefore = counts.counts.find((c) => c.mealType === "LUNCH")!;
  check("but leaves the other sittings alone", lunchBefore.subscribed >= 1, `${lunchBefore.subscribed}`);

  console.log("\nLEAVE REDUCES THE MEAL COUNT");
  const mealLeave = await requestLeave(
    {
      residentId: resident.id,
      fromDate: dayOnly(daysAhead(10)),
      toDate: dayOnly(daysAhead(12)),
      reason: "Att Probe: away, should not be catered for.",
    } as never,
    session
  );
  await decideLeave({ leaveRequestId: mealLeave.id, decision: "APPROVED" } as never, session);

  const awayCounts = await getMealCounts({ date: daysAhead(11) });
  const lunchAway = awayCounts.counts.find((c) => c.mealType === "LUNCH")!;
  check("someone on leave is subtracted from the expected count", lunchAway.onLeave >= 1, `onLeave=${lunchAway.onLeave}`);
  check("expected = subscribed - onLeave", lunchAway.expected === lunchAway.subscribed - lunchAway.onLeave,
    `${lunchAway.subscribed} - ${lunchAway.onLeave} != ${lunchAway.expected}`);

  // ======================================================================
  console.log("\nMENU PLANNING");
  const menu = await upsertMenu(
    { date: daysAgo(1), mealType: "LUNCH", items: ["Dal", "Bhat", "Tarkari"], description: "Att Probe menu" } as never,
    session
  );
  check("a menu is planned for the sitting", menu.mealType === "LUNCH" && menu.items.length === 3);
  check("the expected head count is snapshotted onto it", menu.expectedCount !== null, `${menu.expectedCount}`);

  const reMenu = await upsertMenu(
    { date: daysAgo(1), mealType: "LUNCH", items: ["Dal", "Bhat", "Tarkari", "Achar"] } as never,
    session
  );
  check("re-planning the same sitting updates rather than duplicating", reMenu.id === menu.id && reMenu.items.length === 4);

  const served = await recordServed({ menuPlanId: menu.id, servedCount: 12 } as never, session);
  check("the kitchen can record what was actually served", served.servedCount === 12);

  const withVariance = await getMealCounts({ date: daysAgo(1) });
  const lunch = withVariance.counts.find((c) => c.mealType === "LUNCH")!;
  check("variance is served minus expected", lunch.variance === 12 - lunch.expected, `variance=${lunch.variance}`);

  // ======================================================================
  console.log("\nCALENDAR AND SUMMARY");
  const now = new Date();
  const calendar = await getMonthCalendar({
    residentId: resident.id,
    year: now.getUTCFullYear(),
    month: now.getUTCMonth() + 1,
  });
  const daysThisMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).getUTCDate();
  check(
    "the calendar covers every day of the month",
    calendar.days.length === daysThisMonth,
    `${calendar.days.length} vs ${daysThisMonth}`
  );
  check("days with events are marked present", calendar.days.some((d) => d.mark === "present"));
  check("leave days are marked as leave", calendar.days.some((d) => d.mark === "leave"));

  const mess = await getMessSummary();
  check("the mess summary reports subscribers", mess.subscribers >= 1, `${mess.subscribers}`);
  check("and counts today's meals", typeof mess.mealsToday === "number");


  console.log(`\n${passed} passed, ${failed} failed.`);
  if (failed > 0) process.exitCode = 1;
}

main()
  .catch((error) => {
    console.error("\nVerification crashed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await db.close();
  });
