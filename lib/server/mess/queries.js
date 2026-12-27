import "server-only";
import { db } from "@/lib/db";
import { recordAudit } from "@/lib/server/audit";
import { notFound, ruleViolation } from "@/lib/server/result";
import { add, sum, ZERO } from "@/lib/server/money";

/* ==========================================================================
   MESS & KITCHEN

   The meal count for a sitting is DERIVED from live subscriptions, minus the
   residents who opted out of it, minus anyone away on leave that day. It is
   never a number somebody typed in - the kitchen needs to know how many people
   will actually eat, and residents on leave do not.
   ========================================================================== */

function startOfDay(date) {
  const d = new Date(date);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

function endOfDay(date) {
  const d = new Date(date);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 23, 59, 59, 999));
}

const MEAL_FIELD = {
  BREAKFAST: { includes: "includesBreakfast", optOut: "optOutBreakfast" },
  LUNCH: { includes: "includesLunch", optOut: "optOutLunch" },
  SNACKS: { includes: "includesSnacks", optOut: "optOutSnacks" },
  DINNER: { includes: "includesDinner", optOut: "optOutDinner" },
};

export const MEAL_TYPES = ["BREAKFAST", "LUNCH", "SNACKS", "DINNER"];

/** Meal plans with how many residents are on each. */
export async function listMealPlansWithUsage() {
  const plans = await db.mealPlan.findMany({
    orderBy: { monthlyCharge: "desc" },
    include: {
      subscriptions: { where: { status: "ACTIVE" }, select: { id: true, monthlyCharge: true } },
    },
  });

  return plans.map((p) => ({
    id: p.id,
    code: p.code,
    name: p.name,
    description: p.description,
    isActive: p.isActive,
    monthlyCharge: String(p.monthlyCharge),
    perMealCharge: p.perMealCharge ? String(p.perMealCharge) : null,
    includesBreakfast: p.includesBreakfast,
    includesLunch: p.includesLunch,
    includesSnacks: p.includesSnacks,
    includesDinner: p.includesDinner,
    subscriberCount: p.subscriptions.length,
    monthlyRevenue: p.subscriptions.length
      ? sum(p.subscriptions.map((s) => String(s.monthlyCharge)))
      : ZERO,
  }));
}

/** Active subscriptions with their resident and room. */
export async function listSubscriptions() {
  const subscriptions = await db.mealSubscription.findMany({
    orderBy: [{ status: "asc" }, { startDate: "desc" }],
    include: {
      mealPlan: { select: { id: true, name: true, code: true } },
      resident: {
        select: {
          id: true,
          code: true,
          fullName: true,
          status: true,
          stays: {
            where: { status: { in: ["ACTIVE", "NOTICE_PERIOD"] } },
            take: 1,
            select: {
              bedAssignments: {
                where: { status: "ACTIVE" },
                select: { bed: { select: { label: true, room: { select: { number: true } } } } },
              },
            },
          },
        },
      },
    },
  });

  return subscriptions.map((s) => {
    const assignment = s.resident.stays[0]?.bedAssignments[0] ?? null;
    return {
      id: s.id,
      status: s.status,
      startDate: s.startDate,
      endDate: s.endDate,
      monthlyCharge: String(s.monthlyCharge),
      planId: s.mealPlan.id,
      planName: s.mealPlan.name,
      planCode: s.mealPlan.code,
      residentId: s.resident.id,
      residentCode: s.resident.code,
      residentName: s.resident.fullName,
      residentStatus: s.resident.status,
      roomNumber: assignment?.bed.room.number ?? null,
      bedLabel: assignment?.bed.label ?? null,
      optOutBreakfast: s.optOutBreakfast,
      optOutLunch: s.optOutLunch,
      optOutSnacks: s.optOutSnacks,
      optOutDinner: s.optOutDinner,
    };
  });
}

/**
 * How many people will actually eat each sitting on a given date.
 *
 * Derived, in three steps: who subscribes to a plan that includes the sitting,
 * minus those who opted out of it, minus those on approved leave that day.
 */
export async function getMealCounts({ date } = {}) {
  const day = startOfDay(date ?? new Date());
  const dayEnd = endOfDay(date ?? new Date());

  const [subscriptions, leaves, menus] = await Promise.all([
    db.mealSubscription.findMany({
      where: {
        status: "ACTIVE",
        startDate: { lte: dayEnd },
        OR: [{ endDate: null }, { endDate: { gte: day } }],
        resident: { status: { in: ["ACTIVE", "NOTICE_PERIOD"] } },
      },
      include: { mealPlan: true, resident: { select: { id: true, fullName: true } } },
    }),
    db.leaveRequest.findMany({
      where: {
        status: { in: ["APPROVED", "IN_PROGRESS", "OVERDUE"] },
        fromDate: { lte: dayEnd },
        toDate: { gte: day },
      },
      select: { residentId: true },
    }),
    db.menuPlan.findMany({ where: { date: day } }),
  ]);

  const away = new Set(leaves.map((l) => l.residentId));

  const counts = MEAL_TYPES.map((mealType) => {
    const field = MEAL_FIELD[mealType];
    const eligible = subscriptions.filter((s) => s.mealPlan[field.includes] && !s[field.optOut]);
    const onLeave = eligible.filter((s) => away.has(s.resident.id));
    const menu = menus.find((m) => m.mealType === mealType) ?? null;

    return {
      mealType,
      subscribed: eligible.length,
      onLeave: onLeave.length,
      expected: eligible.length - onLeave.length,
      served: menu?.servedCount ?? null,
      menuPlanId: menu?.id ?? null,
      menuItems: menu?.items ?? [],
      menuDescription: menu?.description ?? null,
      /* Only meaningful once the kitchen has entered what it actually served. */
      variance: menu?.servedCount != null ? menu.servedCount - (eligible.length - onLeave.length) : null,
    };
  });

  return {
    date: day,
    counts,
    totalSubscribers: subscriptions.length,
    awayToday: away.size,
  };
}

/** The week's menus, for the planner. */
export async function getMenuWeek({ startDate } = {}) {
  const start = startOfDay(startDate ?? new Date());
  const end = new Date(start.getTime() + 6 * 86400000);

  const menus = await db.menuPlan.findMany({
    where: { date: { gte: start, lte: endOfDay(end) } },
    orderBy: [{ date: "asc" }, { mealType: "asc" }],
    include: { createdBy: { select: { fullName: true } } },
  });

  const days = [];
  for (let i = 0; i < 7; i += 1) {
    const date = new Date(start.getTime() + i * 86400000);
    days.push({
      date,
      meals: MEAL_TYPES.map((mealType) => {
        const menu = menus.find((m) => m.date.getTime() === date.getTime() && m.mealType === mealType);
        return {
          mealType,
          id: menu?.id ?? null,
          items: menu?.items ?? [],
          description: menu?.description ?? null,
          expectedCount: menu?.expectedCount ?? null,
          servedCount: menu?.servedCount ?? null,
          createdByName: menu?.createdBy?.fullName ?? null,
        };
      }),
    });
  }

  return { start, end, days };
}

/** Kitchen consumables and their stock levels. */
export async function listKitchenStock() {
  const items = await db.stockItem.findMany({
    where: { isKitchenItem: true, isActive: true },
    orderBy: { name: "asc" },
    include: {
      movements: { orderBy: { occurredAt: "desc" }, take: 1, select: { occurredAt: true, type: true } },
    },
  });

  return items.map((i) => ({
    id: i.id,
    code: i.code,
    name: i.name,
    category: i.category,
    unit: i.unit,
    quantityOnHand: String(i.quantityOnHand),
    reorderLevel: String(i.reorderLevel),
    lastUnitCost: i.lastUnitCost ? String(i.lastUnitCost) : null,
    belowReorder: Number(i.quantityOnHand) <= Number(i.reorderLevel),
    lastMovementAt: i.movements[0]?.occurredAt ?? null,
    lastMovementType: i.movements[0]?.type ?? null,
  }));
}

/* --------------------------------------------------------------------------
   Mutations
   -------------------------------------------------------------------------- */

export async function upsertMenu(input, session) {
  const day = startOfDay(input.date);

  return db.$transaction(async (tx) => {
    /* Expected head count is snapshotted when the menu is planned, so the
       kitchen can see what it was catering for even if somebody's leave
       changes afterwards. */
    const { counts } = await getMealCounts({ date: day });
    const expected = counts.find((c) => c.mealType === input.mealType)?.expected ?? null;

    const menu = await tx.menuPlan.upsert({
      where: { date_mealType: { date: day, mealType: input.mealType } },
      update: {
        items: input.items,
        description: input.description ?? null,
        notes: input.notes ?? null,
        expectedCount: expected,
      },
      create: {
        date: day,
        mealType: input.mealType,
        items: input.items,
        description: input.description ?? null,
        notes: input.notes ?? null,
        expectedCount: expected,
        createdById: session.user.id,
      },
    });

    await recordAudit({
      tx,
      session,
      action: "UPDATE",
      entity: "MenuPlan",
      entityId: menu.id,
      summary: `Planned ${input.mealType.toLowerCase()} for ${day.toISOString().slice(0, 10)}`,
      metadata: { items: input.items, expected },
    });

    return menu;
  });
}

export async function recordServed(input, session) {
  return db.$transaction(async (tx) => {
    const menu = await tx.menuPlan.findUnique({ where: { id: input.menuPlanId } });
    if (!menu) throw notFound("Menu");

    const updated = await tx.menuPlan.update({
      where: { id: menu.id },
      data: { servedCount: input.servedCount, notes: input.notes ?? menu.notes },
    });

    await recordAudit({
      tx,
      session,
      action: "UPDATE",
      entity: "MenuPlan",
      entityId: menu.id,
      summary: `Recorded ${input.servedCount} served at ${menu.mealType.toLowerCase()} on ${menu.date
        .toISOString()
        .slice(0, 10)}`,
      metadata: { expected: menu.expectedCount, served: input.servedCount },
    });

    return updated;
  });
}

export async function createMealPlan(input, session) {
  const organizationId = session.user.organizationId;

  const existing = await db.mealPlan.findUnique({
    where: { organizationId_code: { organizationId, code: input.code } },
  });
  if (existing) throw ruleViolation(`A meal plan with code ${input.code} already exists.`);

  return db.$transaction(async (tx) => {
    const plan = await tx.mealPlan.create({
      data: {
        organizationId,
        code: input.code,
        name: input.name,
        includesBreakfast: input.includesBreakfast,
        includesLunch: input.includesLunch,
        includesSnacks: input.includesSnacks,
        includesDinner: input.includesDinner,
        monthlyCharge: input.monthlyCharge,
        perMealCharge: input.perMealCharge ?? null,
        description: input.description ?? null,
      },
    });

    await recordAudit({
      tx,
      session,
      action: "CREATE",
      entity: "MealPlan",
      entityId: plan.id,
      summary: `Created meal plan ${plan.name} at Rs. ${input.monthlyCharge}/month`,
    });

    return plan;
  });
}

export async function subscribeResident(input, session) {
  return db.$transaction(async (tx) => {
    const [resident, plan] = await Promise.all([
      tx.resident.findUnique({
        where: { id: input.residentId },
        select: {
          id: true,
          fullName: true,
          status: true,
          stays: { where: { status: { in: ["ACTIVE", "NOTICE_PERIOD"] } }, take: 1, select: { id: true } },
        },
      }),
      tx.mealPlan.findUnique({ where: { id: input.mealPlanId } }),
    ]);

    if (!resident) throw notFound("Resident");
    if (!plan) throw notFound("Meal plan");
    if (resident.status === "CHECKED_OUT") throw ruleViolation(`${resident.fullName} has checked out.`);

    const stayId = resident.stays[0]?.id ?? null;

    const clash = await tx.mealSubscription.findFirst({
      where: { residentId: resident.id, status: "ACTIVE" },
      include: { mealPlan: { select: { name: true } } },
    });
    if (clash) {
      throw ruleViolation(
        `${resident.fullName} is already on the ${clash.mealPlan.name} plan. Cancel that first, or change it instead.`
      );
    }

    const subscription = await tx.mealSubscription.create({
      data: {
        residentId: resident.id,
        stayId,
        mealPlanId: plan.id,
        status: "ACTIVE",
        startDate: input.startDate,
        /* Snapshotted, so repricing the plan never rewrites a billed month. */
        monthlyCharge: plan.monthlyCharge,
        optOutBreakfast: input.optOutBreakfast,
        optOutLunch: input.optOutLunch,
        optOutSnacks: input.optOutSnacks,
        optOutDinner: input.optOutDinner,
      },
    });

    await recordAudit({
      tx,
      session,
      action: "CREATE",
      entity: "MealSubscription",
      entityId: subscription.id,
      summary: `${resident.fullName} subscribed to ${plan.name} at Rs. ${String(plan.monthlyCharge)}/month`,
    });

    return subscription;
  });
}

export async function changeSubscription(input, session) {
  return db.$transaction(async (tx) => {
    const subscription = await tx.mealSubscription.findUnique({
      where: { id: input.subscriptionId },
      include: { resident: { select: { fullName: true } }, mealPlan: { select: { name: true } } },
    });
    if (!subscription) throw notFound("Subscription");

    const updated = await tx.mealSubscription.update({
      where: { id: subscription.id },
      data: {
        ...(input.status ? { status: input.status } : {}),
        ...(input.status === "CANCELLED" ? { endDate: input.endDate ?? new Date() } : {}),
        ...(input.optOutBreakfast !== undefined ? { optOutBreakfast: input.optOutBreakfast } : {}),
        ...(input.optOutLunch !== undefined ? { optOutLunch: input.optOutLunch } : {}),
        ...(input.optOutSnacks !== undefined ? { optOutSnacks: input.optOutSnacks } : {}),
        ...(input.optOutDinner !== undefined ? { optOutDinner: input.optOutDinner } : {}),
      },
    });

    await recordAudit({
      tx,
      session,
      action: "UPDATE",
      entity: "MealSubscription",
      entityId: subscription.id,
      summary: `Updated ${subscription.resident.fullName}'s ${subscription.mealPlan.name} subscription`,
      before: {
        status: subscription.status,
        optOutBreakfast: subscription.optOutBreakfast,
        optOutLunch: subscription.optOutLunch,
        optOutDinner: subscription.optOutDinner,
      },
      after: {
        status: updated.status,
        optOutBreakfast: updated.optOutBreakfast,
        optOutLunch: updated.optOutLunch,
        optOutDinner: updated.optOutDinner,
      },
    });

    return updated;
  });
}

/** Headline mess figures. */
export async function getMessSummary() {
  const [today, plans, stock] = await Promise.all([
    getMealCounts({}),
    listMealPlansWithUsage(),
    listKitchenStock(),
  ]);

  const monthlyRevenue = plans.length ? plans.reduce((t, p) => add(t, p.monthlyRevenue), ZERO) : ZERO;

  return {
    subscribers: today.totalSubscribers,
    awayToday: today.awayToday,
    mealsToday: today.counts.reduce((t, c) => t + c.expected, 0),
    monthlyRevenue,
    lowStock: stock.filter((s) => s.belowReorder).length,
    planCount: plans.filter((p) => p.isActive).length,
  };
}
