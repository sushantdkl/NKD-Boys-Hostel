"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/server/auth";
import { ok, toFailure } from "@/lib/server/result";
import {
  mealPlanSchema,
  menuPlanSchema,
  recordServedSchema,
  subscriptionChangeSchema,
  subscriptionSchema,
} from "@/lib/validation/attendance";
import {
  changeSubscription,
  createMealPlan,
  getMealCounts,
  recordServed,
  subscribeResident,
  upsertMenu,
} from "@/lib/server/mess/queries";

function refresh() {
  revalidatePath("/admin/mess");
  revalidatePath("/admin/residents");
  revalidatePath("/admin");
}

export async function upsertMenuAction(payload) {
  try {
    const session = await requirePermission("mess.menu.manage");
    const menu = await upsertMenu(menuPlanSchema.parse(payload), session);
    refresh();
    return ok({ id: menu.id, date: menu.date, mealType: menu.mealType });
  } catch (error) {
    return toFailure(error).body;
  }
}

export async function recordServedAction(payload) {
  try {
    const session = await requirePermission("mess.menu.manage");
    const menu = await recordServed(recordServedSchema.parse(payload), session);
    refresh();
    return ok({ id: menu.id, servedCount: menu.servedCount });
  } catch (error) {
    return toFailure(error).body;
  }
}

export async function createMealPlanAction(payload) {
  try {
    const session = await requirePermission("mess.plan.manage");
    const plan = await createMealPlan(mealPlanSchema.parse(payload), session);
    refresh();
    return ok({ id: plan.id, name: plan.name, code: plan.code });
  } catch (error) {
    return toFailure(error).body;
  }
}

export async function subscribeResidentAction(payload) {
  try {
    const session = await requirePermission("mess.subscription.manage");
    const subscription = await subscribeResident(subscriptionSchema.parse(payload), session);
    refresh();
    return ok({ id: subscription.id });
  } catch (error) {
    return toFailure(error).body;
  }
}

export async function changeSubscriptionAction(payload) {
  try {
    const session = await requirePermission("mess.subscription.manage");
    const subscription = await changeSubscription(subscriptionChangeSchema.parse(payload), session);
    refresh();
    return ok({ id: subscription.id, status: subscription.status });
  } catch (error) {
    return toFailure(error).body;
  }
}

export async function mealCountsAction(date) {
  try {
    await requirePermission("mess.plan.view");
    return ok(await getMealCounts({ date: date ? new Date(date) : undefined }));
  } catch (error) {
    return toFailure(error).body;
  }
}
