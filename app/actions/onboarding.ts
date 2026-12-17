"use server";

import { requireActiveTenantSession } from "@/lib/tenant-guard";
import { tenantRepository } from "@/lib/repositories/tenant.repository";
import { menuRepository } from "@/lib/repositories/menu.repository";
import { sanitizeSafeUrl } from "@/lib/storefront/core/landing-schema";
import { revalidatePath } from "next/cache";

export async function saveOnboardingAction(data: {
  restaurantName?: string;
  slogan?: string;
  phone?: string;
  logoUrl?: string;
  brandColor?: string;
  categoryName?: string;
  itemName?: string;
  itemPrice?: number;
}) {
  const guard = await requireActiveTenantSession();
  if (!guard.ok) return { success: false, message: guard.error };

  const cleanLogoUrl = data.logoUrl?.trim() ? sanitizeSafeUrl(data.logoUrl) : undefined;
  if (data.logoUrl?.trim() && !cleanLogoUrl) {
    return { success: false, message: "URL de logotipo inválida" };
  }

  try {
    await tenantRepository.updateSettings(guard.session.tenantId, {
      onboarding: true,
      ...(data.restaurantName?.trim() ? { name: data.restaurantName.trim().slice(0, 120) } : {}),
      ...(data.slogan?.trim() ? { description: data.slogan.trim().slice(0, 500) } : {}),
      ...(data.phone?.trim() ? { phone: data.phone.trim().slice(0, 32) } : {}),
      ...(cleanLogoUrl ? { logoUrl: cleanLogoUrl } : {}),
      ...(data.brandColor?.trim() ? { brandColor: data.brandColor.trim().slice(0, 16) } : {}),
    });

    if (
      data.categoryName?.trim() &&
      data.itemName?.trim() &&
      typeof data.itemPrice === "number" &&
      Number.isFinite(data.itemPrice) &&
      data.itemPrice > 0
    ) {
      const menu = await menuRepository.getFullMenu(guard.session.tenantId);
      if (menu) {
        const category = await menuRepository.createCategory(
          guard.session.tenantId,
          menu.id,
          {
            name: data.categoryName.trim().slice(0, 100),
          }
        );
        await menuRepository.createMenuItem(guard.session.tenantId, category.id, {
          name: data.itemName.trim().slice(0, 140),
          price: data.itemPrice,
        });
      }
    }

    revalidatePath("/dashboard/inicio");
    revalidatePath("/dashboard/catalogo");
    revalidatePath("/dashboard/tienda/configuraciones/general");

    return { success: true, message: "Configuración guardada correctamente" };
  } catch (error) {
    console.error("Error saving onboarding:", error);
    return { success: false, message: "No se pudo guardar la configuración" };
  }
}
