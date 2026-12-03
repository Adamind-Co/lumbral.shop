"use server";

import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/session";
import { assertSuperAdmin } from "@/lib/admin-auth";
import {
  prospectRepository,
  type ProspectPriority,
  type ProspectRecord,
  type ProspectStatus,
} from "@/lib/repositories/prospect.repository";

export type ProspectActionResult<T = unknown> = {
  success: boolean;
  message: string;
  data?: T;
};

async function verifySuperAdmin() {
  const session = await getSession();
  assertSuperAdmin(session);
  return session!;
}

export async function createProspectAction(params: {
  businessName: string;
  contactName?: string;
  phone?: string;
  whatsapp?: string;
  email?: string;
  city?: string;
  address?: string;
  businessCategory?: string;
  instagramUrl?: string;
  status?: ProspectStatus;
  priority?: ProspectPriority;
  source?: string;
  notes?: string;
  nextFollowUpAt?: string | null;
}): Promise<ProspectActionResult<ProspectRecord>> {
  try {
    await verifySuperAdmin();

    const created = await prospectRepository.create({
      ...params,
      nextFollowUpAt: params.nextFollowUpAt ? new Date(params.nextFollowUpAt) : null,
    });

    revalidatePath("/a/g/s");
    return {
      success: true,
      message: `Prospecto "${created.businessName}" guardado`,
      data: created,
    };
  } catch (err) {
    console.error("createProspectAction error:", err);
    return {
      success: false,
      message: err instanceof Error ? err.message : "Error al guardar prospecto",
    };
  }
}

export async function updateProspectAction(params: {
  id: string;
  businessName?: string;
  contactName?: string | null;
  phone?: string | null;
  whatsapp?: string | null;
  email?: string | null;
  city?: string | null;
  address?: string | null;
  businessCategory?: string;
  instagramUrl?: string | null;
  status?: ProspectStatus;
  priority?: ProspectPriority;
  source?: string | null;
  notes?: string | null;
  nextFollowUpAt?: string | null;
  convertedTenantId?: string | null;
}): Promise<ProspectActionResult<ProspectRecord>> {
  try {
    await verifySuperAdmin();
    const { id, nextFollowUpAt, ...rest } = params;

    const updated = await prospectRepository.update(id, {
      ...rest,
      ...(nextFollowUpAt !== undefined
        ? { nextFollowUpAt: nextFollowUpAt ? new Date(nextFollowUpAt) : null }
        : {}),
    });

    revalidatePath("/a/g/s");
    return {
      success: true,
      message: "Prospecto actualizado",
      data: updated,
    };
  } catch (err) {
    console.error("updateProspectAction error:", err);
    return {
      success: false,
      message: err instanceof Error ? err.message : "Error al actualizar prospecto",
    };
  }
}

export async function deleteProspectAction(id: string): Promise<ProspectActionResult> {
  try {
    await verifySuperAdmin();
    await prospectRepository.delete(id);
    revalidatePath("/a/g/s");
    return { success: true, message: "Prospecto eliminado" };
  } catch (err) {
    console.error("deleteProspectAction error:", err);
    return {
      success: false,
      message: err instanceof Error ? err.message : "Error al eliminar prospecto",
    };
  }
}
