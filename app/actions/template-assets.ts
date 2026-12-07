"use server";

import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/session";
import { isSuperAdmin } from "@/lib/admin-auth";
import { templateAssetRepository } from "@/lib/repositories/template-asset.repository";
import { LUMA_TEMPLATES } from "@/lib/templates/registry";

export async function updateTemplatePreviewImageAction(
  templateId: string,
  previewImageUrl: string | null
): Promise<{ success: boolean; message: string }> {
  try {
    const session = await getSession();
    if (!session || !isSuperAdmin(session)) {
      return { success: false, message: "No autorizado" };
    }
    if (!templateId?.trim()) {
      return { success: false, message: "Plantilla inválida" };
    }

    await templateAssetRepository.upsertPreviewImage(templateId.trim(), previewImageUrl);
    revalidatePath("/dashboard/tienda/diseno");
    revalidatePath("/a/g/s");

    return {
      success: true,
      message: previewImageUrl
        ? "Imagen de muestra actualizada"
        : "Imagen personalizada eliminada",
    };
  } catch (error) {
    console.error("[updateTemplatePreviewImageAction] Error:", error);
    return {
      success: false,
      message: "No se pudo guardar la imagen de la plantilla",
    };
  }
}

export async function toggleTemplateEnabledAction(
  templateId: string,
  isEnabled: boolean
): Promise<{ success: boolean; message: string }> {
  try {
    const session = await getSession();
    if (!session || !isSuperAdmin(session)) {
      return { success: false, message: "No autorizado" };
    }

    const cleanId = templateId?.trim();
    if (!cleanId || !LUMA_TEMPLATES.some((t) => t.id === cleanId)) {
      return { success: false, message: "Plantilla inválida" };
    }

    if (!isEnabled) {
      const disabledIds = await templateAssetRepository.getDisabledTemplateIds();
      const hasOtherEnabled = LUMA_TEMPLATES.some(
        (t) => t.id !== cleanId && !disabledIds.includes(t.id)
      );
      if (!hasOtherEnabled) {
        return {
          success: false,
          message: "Debe quedar al menos una plantilla habilitada",
        };
      }
    }

    await templateAssetRepository.setTemplateEnabled(cleanId, isEnabled);
    revalidatePath("/dashboard/tienda/diseno");
    revalidatePath("/dashboard/inicio");
    revalidatePath("/a/g/s");

    return {
      success: true,
      message: isEnabled ? "Plantilla habilitada" : "Plantilla deshabilitada",
    };
  } catch (error) {
    console.error("[toggleTemplateEnabledAction] Error:", error);
    return {
      success: false,
      message: "No se pudo actualizar el estado de la plantilla",
    };
  }
}
