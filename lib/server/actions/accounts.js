"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/server/auth";
import { ok, toFailure } from "@/lib/server/result";
import {
  approveExpenseSchema,
  expenseSchema,
  payExpenseSchema,
  vendorSchema,
} from "@/lib/validation/billing";
import { createExpense, createVendor, decideExpense, payExpense } from "@/lib/server/accounts/queries";

/* Accounts-side actions: expenses and vendors. Every one is permission-checked
   on the server before it validates. */

function refresh() {
  revalidatePath("/admin/accounts");
  revalidatePath("/admin/billing");
  revalidatePath("/admin");
}

export async function createExpenseAction(payload) {
  try {
    const session = await requirePermission("accounts.expense.create");
    const expense = await createExpense(expenseSchema.parse(payload), session);
    refresh();
    return ok({ id: expense.id, code: expense.code, totalAmount: String(expense.totalAmount) });
  } catch (error) {
    return toFailure(error).body;
  }
}

export async function decideExpenseAction(payload) {
  try {
    const session = await requirePermission("accounts.expense.approve");
    const expense = await decideExpense(approveExpenseSchema.parse(payload), session);
    refresh();
    return ok({ id: expense.id, status: expense.status });
  } catch (error) {
    return toFailure(error).body;
  }
}

export async function payExpenseAction(payload) {
  try {
    const session = await requirePermission("accounts.expense.approve");
    const expense = await payExpense(payExpenseSchema.parse(payload), session);
    refresh();
    return ok({ id: expense.id, status: expense.status });
  } catch (error) {
    return toFailure(error).body;
  }
}

export async function createVendorAction(payload) {
  try {
    const session = await requirePermission("accounts.vendor.manage");
    const vendor = await createVendor(vendorSchema.parse(payload), session);
    refresh();
    return ok({ id: vendor.id, name: vendor.name, code: vendor.code });
  } catch (error) {
    return toFailure(error).body;
  }
}
