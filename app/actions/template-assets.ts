"use server";

import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/session";
import { isSuperAdmin } from "@/lib/admin-auth";
import { templateAssetRepository } from "@/lib/repositories/template-asset.repository";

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
    revalidatePath("/landing");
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
