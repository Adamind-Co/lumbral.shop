"use server";

import { getSession } from "@/lib/session";
import { isSuperAdmin } from "@/lib/admin-auth";
import { accessRepository } from "@/lib/repositories/access.repository";
import { platformSession, wahaFromEnv } from "@/lib/modules/whatsapp/factory";
import { isSessionName, type WhatsAppSession } from "@/lib/modules/whatsapp/session";

/**
 * Superadmin only: the WAHA key can use every session, so a store that could
 * choose its own session name could send messages from another store's number.
 */
async function assertAdmin(): Promise<boolean> {
  const session = await getSession();
  return Boolean(session && isSuperAdmin(session));
}

export interface TenantWhatsAppSessionData {
  /** null = uses the platform's session */
  session: string | null;
  platformSession: string;
  /** Sessions that exist in WAHA; null when WAHA is not configured or does not answer */
  available: WhatsAppSession[] | null;
}

export async function getTenantWhatsAppSessionAction(
  tenantId: string
): Promise<{ success: true; data: TenantWhatsAppSessionData } | { success: false; message: string }> {
  try {
    if (!(await assertAdmin())) return { success: false, message: "No autorizado" };
    const [session, available] = await Promise.all([
      accessRepository.getWhatsAppSession(String(tenantId)),
      wahaFromEnv()?.listSessions() ?? null,
    ]);
    return { success: true, data: { session, platformSession: platformSession(), available } };
  } catch (error) {
    console.error("[whatsapp] getTenantWhatsAppSessionAction", error);
    return { success: false, message: "No se pudo cargar la sesión de WhatsApp" };
  }
}

export async function setTenantWhatsAppSessionAction(
  tenantId: string,
  rawSession: string
): Promise<{ success: true; session: string | null; sharedWith: string[] } | { success: false; message: string }> {
  try {
    if (!(await assertAdmin())) return { success: false, message: "No autorizado" };
    const session = String(rawSession ?? "").trim() || null;
    if (session && !isSessionName(session)) {
      return { success: false, message: "El nombre solo puede tener letras, números, guiones y guion bajo" };
    }
    const sharedWith = await accessRepository.setWhatsAppSession(String(tenantId), session);
    return { success: true, session, sharedWith };
  } catch (error) {
    console.error("[whatsapp] setTenantWhatsAppSessionAction", error);
    return { success: false, message: "No se pudo guardar la sesión" };
  }
}
