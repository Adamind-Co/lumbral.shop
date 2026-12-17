"use server";

import { getSession } from "@/lib/session";
import { assertSuperAdmin } from "@/lib/admin-auth";
import {
  supportTicketRepository,
  type SupportTicketRecord,
  type TicketStatus,
  type TicketPriority,
  type TicketCategory,
} from "@/lib/repositories/support-ticket.repository";
import { revalidatePath } from "next/cache";

export type TicketActionResult<T = unknown> = {
  success: boolean;
  message: string;
  data?: T;
};

const VALID_STATUSES = new Set<TicketStatus>(["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"]);
const VALID_PRIORITIES = new Set<TicketPriority>(["LOW", "MEDIUM", "HIGH", "URGENT"]);
const VALID_CATEGORIES = new Set<TicketCategory>([
  "TECHNICAL",
  "BILLING",
  "FEATURE_REQUEST",
  "ONBOARDING",
  "GENERAL",
]);

function normalizePriority(value?: string): TicketPriority {
  if (value && VALID_PRIORITIES.has(value as TicketPriority)) {
    return value as TicketPriority;
  }
  return "MEDIUM";
}

function normalizeCategory(value?: string): TicketCategory {
  if (value && VALID_CATEGORIES.has(value as TicketCategory)) {
    return value as TicketCategory;
  }
  return "GENERAL";
}

async function verifyAdminAuth() {
  const session = await getSession();
  assertSuperAdmin(session);
  return session!;
}

export async function getTenantTicketsAction(
  tenantId: string
): Promise<TicketActionResult<SupportTicketRecord[]>> {
  try {
    await verifyAdminAuth();
    const tickets = await supportTicketRepository.findByTenantId(tenantId, true);
    return { success: true, message: "Tickets obtenidos con éxito", data: tickets };
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Error al obtener tickets";
    return { success: false, message: msg };
  }
}

export async function getRecentTicketsAction(
  limit = 10
): Promise<TicketActionResult<SupportTicketRecord[]>> {
  try {
    await verifyAdminAuth();
    const safeLimit = Number.isFinite(limit) ? Math.min(100, Math.max(1, Math.round(limit))) : 10;
    const tickets = await supportTicketRepository.findRecent(safeLimit);
    return { success: true, message: "Tickets recientes obtenidos", data: tickets };
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Error al obtener tickets";
    return { success: false, message: msg };
  }
}

export async function getTicketStatsAction(): Promise<
  TicketActionResult<{
    total: number;
    open: number;
    inProgress: number;
    resolved: number;
    urgent: number;
  }>
> {
  try {
    await verifyAdminAuth();
    const stats = await supportTicketRepository.getStats();
    return { success: true, message: "Estadísticas obtenidas", data: stats };
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Error al obtener estadísticas";
    return { success: false, message: msg };
  }
}

export async function createSupportTicketAction(params: {
  tenantId: string;
  title: string;
  description: string;
  priority?: TicketPriority;
  category?: TicketCategory;
  authorName?: string;
  notes?: string;
}): Promise<TicketActionResult<SupportTicketRecord>> {
  try {
    const session = await verifyAdminAuth();

    if (!params.tenantId || !params.title?.trim() || !params.description?.trim()) {
      return {
        success: false,
        message: "El tenant, título y descripción son requeridos.",
      };
    }

    const ticket = await supportTicketRepository.create(
      {
        tenantId: params.tenantId,
        title: params.title.trim().slice(0, 160),
        description: params.description.trim().slice(0, 4000),
        priority: normalizePriority(params.priority),
        category: normalizeCategory(params.category),
        authorName: (params.authorName || session.email || "Super Admin").slice(0, 120),
        notes: params.notes?.trim().slice(0, 4000),
      },
      true
    );

    revalidatePath("/a/g/s");
    return {
      success: true,
      message: "Ticket registrado correctamente.",
      data: ticket,
    };
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Error al crear ticket";
    return { success: false, message: msg };
  }
}

export async function updateSupportTicketStatusAction(params: {
  id: string;
  status: TicketStatus;
  notes?: string;
}): Promise<TicketActionResult<SupportTicketRecord>> {
  try {
    await verifyAdminAuth();

    if (!params.id || !VALID_STATUSES.has(params.status)) {
      return { success: false, message: "ID y estado válido requeridos." };
    }

    const ticket = await supportTicketRepository.update(params.id, {
      status: params.status,
      notes: params.notes !== undefined ? params.notes.trim().slice(0, 4000) : undefined,
    });

    revalidatePath("/a/g/s");
    return {
      success: true,
      message: `Ticket actualizado a estado: ${params.status}`,
      data: ticket,
    };
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Error al actualizar ticket";
    return { success: false, message: msg };
  }
}

export async function updateSupportTicketNoteAction(params: {
  id: string;
  notes: string;
}): Promise<TicketActionResult<SupportTicketRecord>> {
  try {
    await verifyAdminAuth();

    if (!params.id) {
      return { success: false, message: "ID requerido." };
    }

    const ticket = await supportTicketRepository.update(params.id, {
      notes: (params.notes ?? "").trim().slice(0, 4000),
    });

    revalidatePath("/a/g/s");
    revalidatePath("/dashboard/soporte");

    return {
      success: true,
      message: "Nota de seguimiento guardada.",
      data: ticket,
    };
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Error al guardar nota";
    return { success: false, message: msg };
  }
}

/**
 * Tenant-facing action: allows store owner / manager to report an issue or create a ticket.
 */
export async function createTenantSupportTicketAction(params: {
  title: string;
  description: string;
  priority?: TicketPriority;
  category?: TicketCategory;
}): Promise<TicketActionResult<SupportTicketRecord>> {
  try {
    const session = await getSession();
    if (!session || !session.tenantId) {
      return {
        success: false,
        message: "Debes iniciar sesión para registrar una novedad.",
      };
    }

    if (!params.title?.trim() || !params.description?.trim()) {
      return {
        success: false,
        message: "El título y la descripción son requeridos.",
      };
    }

    const ticket = await supportTicketRepository.create({
      tenantId: session.tenantId,
      title: params.title.trim().slice(0, 160),
      description: params.description.trim().slice(0, 4000),
      priority: normalizePriority(params.priority),
      category: normalizeCategory(params.category),
      authorName: (session.email || "Tienda").slice(0, 120),
    });

    revalidatePath("/dashboard/soporte");
    revalidatePath("/a/g/s");

    return {
      success: true,
      message: "Tu ticket ha sido registrado correctamente. El equipo de soporte lo atenderá a la brevedad.",
      data: ticket,
    };
  } catch {
    return { success: false, message: "Error al crear ticket de soporte" };
  }
}

/**
 * Tenant-facing query: fetch tickets for the currently logged in tenant.
 */
export async function getTenantSelfTicketsAction(): Promise<
  TicketActionResult<SupportTicketRecord[]>
> {
  try {
    const session = await getSession();
    if (!session || !session.tenantId) {
      return { success: false, message: "No autenticado" };
    }

    const tickets = await supportTicketRepository.findByTenantId(session.tenantId);
    return { success: true, message: "Tickets obtenidos", data: tickets };
  } catch {
    return { success: false, message: "Error al obtener tickets" };
  }
}
