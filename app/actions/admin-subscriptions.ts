"use server";

import { getSession, revalidateUserSession } from "@/lib/session";
import { subscriptionAdminRepository } from "@/lib/repositories/subscription-admin.repository";
import { tenantRepository } from "@/lib/repositories/tenant.repository";
import { revalidateTenantCache, revalidateTenantMetaCache, revalidateMenuCache } from "@/lib/cache";
import { revalidatePath } from "next/cache";
import { assertSuperAdmin } from "@/lib/admin-auth";
import { withPlatformAdmin } from "@/lib/db/rls";
import type { PlanKey } from "@/lib/types";

export type AdminActionResult<T = unknown> = {
  success: boolean;
  message: string;
  data?: T;
};

async function verifyAdminAuth() {
  const session = await getSession();
  assertSuperAdmin(session);
  return session!;
}

async function revalidateTenantUsersAndPaths(tenantId: string, slug?: string) {
  try {
    revalidateTenantMetaCache(tenantId);
    if (slug) {
      revalidateTenantCache(slug);
      revalidateMenuCache(tenantId, slug);
    }
    const tenantUsers = await withPlatformAdmin((tx) =>
      tx.user.findMany({
        where: { tenantId },
        select: { id: true },
      })
    );
    for (const u of tenantUsers) {
      revalidateUserSession(u.id);
    }
    revalidatePath("/a/g/s");
    revalidatePath("/", "layout");
  } catch (err) {
    console.error("Failed to revalidate tenant users cache:", err);
  }
}

/**
 * Convert a Demo client to the paid Plan Emprendedor for X days.
 */
export async function convertDemoToPaidAction(params: {
  tenantId: string;
  days: number;
  amountCop: number;
  customPriceCop?: number | null;
  stackRemainingDays?: boolean;
  note?: string;
}): Promise<AdminActionResult> {
  try {
    const session = await verifyAdminAuth();

    await subscriptionAdminRepository.convertDemoToPaid({
      tenantId: params.tenantId,
      days: params.days,
      amountCop: params.amountCop,
      customPriceCop: params.customPriceCop,
      stackRemainingDays: params.stackRemainingDays,
      note: params.note,
      actor: session.email || session.userId,
    });

    const tenant = await tenantRepository.findById(params.tenantId);
    await revalidateTenantUsersAndPaths(params.tenantId, tenant?.slug);

    return {
      success: true,
      message: `Cliente pasado a Plan Emprendedor (${params.days} días)`,
    };
  } catch (error) {
    console.error("convertDemoToPaidAction error:", error);
    return {
      success: false,
      message: error instanceof Error ? error.message : "Error al activar Plan Emprendedor",
    };
  }
}

/**
 * Extend a subscription (Demo or Plan Emprendedor) by X days or custom end date.
 */
export async function extendSubscriptionAction(params: {
  subscriptionId: string;
  tenantId: string;
  daysToAdd: number;
  newEndDate?: string;
  note?: string;
  amount?: number;
  customPriceCop?: number | null;
}): Promise<AdminActionResult> {
  try {
    const session = await verifyAdminAuth();

    await subscriptionAdminRepository.extendSubscription({
      subscriptionId: params.subscriptionId,
      daysToAdd: params.daysToAdd,
      newEndDate: params.newEndDate ? new Date(params.newEndDate) : undefined,
      note: params.note,
      amount: params.amount,
      customPriceCop: params.customPriceCop,
      actor: session.email || session.userId,
    });

    const tenant = await tenantRepository.findById(params.tenantId);
    await revalidateTenantUsersAndPaths(params.tenantId, tenant?.slug);

    return {
      success: true,
      message: `Vigencia extendida (+${params.daysToAdd} días)`,
    };
  } catch (error) {
    console.error("Failed to extend subscription:", error);
    return {
      success: false,
      message: error instanceof Error ? error.message : "Error al extender vigencia",
    };
  }
}

/**
 * Explicitly edit subscription plan, start/end dates, and lifecycle status.
 */
export async function updateSubscriptionDatesAction(params: {
  subscriptionId: string;
  tenantId: string;
  planKey?: PlanKey;
  startDate: string | null;
  endDate: string | null;
  status: string;
  customPriceCop?: number | null;
  note?: string;
}): Promise<AdminActionResult> {
  try {
    const session = await verifyAdminAuth();

    await subscriptionAdminRepository.updateSubscriptionDates({
      subscriptionId: params.subscriptionId,
      planKey: params.planKey,
      startDate: params.startDate ? new Date(params.startDate) : null,
      endDate: params.endDate ? new Date(params.endDate) : null,
      status: params.status,
      customPriceCop: params.customPriceCop,
      note: params.note,
      actor: session.email || session.userId,
    });

    const tenant = await tenantRepository.findById(params.tenantId);
    await revalidateTenantUsersAndPaths(params.tenantId, tenant?.slug);

    return {
      success: true,
      message: "Plan, fechas y estado actualizados",
    };
  } catch (error) {
    console.error("Failed to update subscription dates:", error);
    return {
      success: false,
      message: error instanceof Error ? error.message : "Error al actualizar fechas",
    };
  }
}

/**
 * Toggle store active / blocked state (and optionally block/unblock its owner users).
 */
export async function toggleTenantStatusAction(params: {
  tenantId: string;
  isActive: boolean;
  blockUsers?: boolean;
  reason?: string;
}): Promise<AdminActionResult> {
  try {
    const session = await verifyAdminAuth();

    await subscriptionAdminRepository.toggleTenantStatus({
      tenantId: params.tenantId,
      isActive: params.isActive,
      blockUsers: params.blockUsers,
      reason: params.reason,
      actor: session.email || session.userId,
    });

    const tenant = await tenantRepository.findById(params.tenantId);
    await revalidateTenantUsersAndPaths(params.tenantId, tenant?.slug);

    return {
      success: true,
      message: params.isActive
        ? "Tienda reactivada"
        : "Tienda bloqueada y pausada del catálogo público",
    };
  } catch (error) {
    console.error("Failed to toggle tenant status:", error);
    return {
      success: false,
      message: error instanceof Error ? error.message : "Error al cambiar estado de la tienda",
    };
  }
}

/**
 * Permanently delete a store after verifying typed slug confirmation.
 */
export async function deleteTenantAction(params: {
  tenantId: string;
  confirmationSlug: string;
}): Promise<AdminActionResult> {
  try {
    const session = await verifyAdminAuth();

    const deleted = await subscriptionAdminRepository.deleteTenant({
      tenantId: params.tenantId,
      confirmationSlug: params.confirmationSlug,
      currentAdminId: session.userId,
    });

    for (const uid of deleted.deletedUserIds) {
      revalidateUserSession(uid);
    }
    revalidateTenantMetaCache(params.tenantId);
    revalidateTenantCache(deleted.slug);
    revalidateMenuCache(params.tenantId, deleted.slug);
    revalidatePath("/a/g/s");
    revalidatePath("/", "layout");

    return {
      success: true,
      message: `Tienda "${deleted.name}" eliminada permanentemente`,
    };
  } catch (error) {
    console.error("deleteTenantAction error:", error);
    return {
      success: false,
      message: error instanceof Error ? error.message : "Error al eliminar la tienda",
    };
  }
}

/**
 * Fetch complete audit events for a subscription.
 */
export async function getSubscriptionAuditHistoryAction(
  subscriptionId: string
): Promise<
  AdminActionResult<
    Array<{
      id: string;
      createdAt: string;
      type: string;
      amount: number | null;
      currency: string;
      fromPlanKey: string | null;
      toPlanKey: string | null;
      note: string | null;
      metadata: Record<string, unknown> | null;
    }>
  >
> {
  try {
    await verifyAdminAuth();

    const events = await subscriptionAdminRepository.getSubscriptionEvents(subscriptionId);

    const formatted = events.map((e) => {
      let meta: Record<string, unknown> | null = null;
      if (e.metadata) {
        try {
          meta = JSON.parse(e.metadata);
        } catch {
          meta = null;
        }
      }
      return {
        id: e.id,
        createdAt: e.createdAt.toISOString(),
        type: e.type,
        amount: e.amount,
        currency: e.currency,
        fromPlanKey: e.fromPlanKey,
        toPlanKey: e.toPlanKey,
        note: e.note,
        metadata: meta,
      };
    });

    return {
      success: true,
      message: "Historial cargado",
      data: formatted,
    };
  } catch (error) {
    console.error("Failed to get audit history:", error);
    return {
      success: false,
      message: error instanceof Error ? error.message : "Error al cargar historial",
    };
  }
}
