import { unstable_cache } from "next/cache";
import { prisma } from "@/lib/prisma";
import { CACHE_TAGS, CACHE_TTL } from "@/lib/cache";
import {
  buildPaymentMethodDefinition,
  COLOMBIAN_PAYMENT_METHODS,
  isValidPaymentMethodId,
  type LandingPayload,
  type PaymentMethodDefinition,
} from "@/lib/types/landing";

export function normalizePaymentMethodSlugId(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 48);
}

let tableBootstrapped = false;

async function ensureTableExists() {
  if (tableBootstrapped) return;
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "PaymentMethodAsset" (
      "id" TEXT NOT NULL,
      "label" TEXT NOT NULL,
      "logoUrl" TEXT,
      "isActive" BOOLEAN NOT NULL DEFAULT true,
      "isSystem" BOOLEAN NOT NULL DEFAULT false,
      "sortOrder" INTEGER NOT NULL DEFAULT 0,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "PaymentMethodAsset_pkey" PRIMARY KEY ("id")
    );
  `);
  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS "PaymentMethodAsset_isActive_sortOrder_idx"
    ON "PaymentMethodAsset"("isActive", "sortOrder");
  `);
  tableBootstrapped = true;
}

async function ensureDefaultPaymentMethodsSeeded() {
  let existingCount = 0;
  try {
    existingCount = await prisma.paymentMethodAsset.count();
  } catch {
    await ensureTableExists();
    existingCount = await prisma.paymentMethodAsset.count();
  }
  if (existingCount > 0) return;

  await prisma.paymentMethodAsset.createMany({
    data: COLOMBIAN_PAYMENT_METHODS.map((m, idx) => ({
      id: m.id,
      label: m.label,
      logoUrl: null,
      isActive: true,
      isSystem: true,
      sortOrder: idx,
    })),
    skipDuplicates: true,
  });
}

function mapRowToDefinition(row: {
  id: string;
  label: string;
  logoUrl: string | null;
  isActive: boolean;
  isSystem: boolean;
  sortOrder: number;
}): PaymentMethodDefinition {
  const baseMatch = COLOMBIAN_PAYMENT_METHODS.find((m) => m.id === row.id);
  return buildPaymentMethodDefinition({
    id: row.id,
    slug: baseMatch?.slug ?? row.id.replace(/_/g, "-"),
    label: row.label,
    shortLabel:
      baseMatch && row.label === baseMatch.label ? baseMatch.shortLabel : row.label,
    logoUrl: row.logoUrl,
    isSystem: row.isSystem,
    isActive: row.isActive,
    sortOrder: row.sortOrder,
  });
}

const fetchCachedActivePaymentMethods = unstable_cache(
  async (): Promise<PaymentMethodDefinition[]> => {
    try {
      await ensureDefaultPaymentMethodsSeeded();
      const rows = await prisma.paymentMethodAsset.findMany({
        where: { isActive: true },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      });
      if (rows.length === 0) return [...COLOMBIAN_PAYMENT_METHODS];
      return rows.map(mapRowToDefinition);
    } catch {
      return [...COLOMBIAN_PAYMENT_METHODS];
    }
  },
  ["luma-active-payment-methods"],
  {
    revalidate: CACHE_TTL.plans,
    tags: [CACHE_TAGS.paymentMethods],
  }
);

export const paymentMethodRepository = {
  /**
   * Lists all payment methods (active + inactive) for SuperAdmin (`/a/g/s`).
   * Automatically seeds the 6 base Colombian methods on first run.
   */
  async listAllAdmin(): Promise<PaymentMethodDefinition[]> {
    try {
      await ensureDefaultPaymentMethodsSeeded();
      const rows = await prisma.paymentMethodAsset.findMany({
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      });
      return rows.map(mapRowToDefinition);
    } catch {
      return [...COLOMBIAN_PAYMENT_METHODS];
    }
  },

  /**
   * Lists active payment methods for `Mi Página` and public storefronts (cached + tag-invalidated).
   */
  async listActive(): Promise<PaymentMethodDefinition[]> {
    return fetchCachedActivePaymentMethods();
  },

  /**
   * Attaches the live payment methods catalog snapshot into a LandingPayload
   * so all 6 templates render custom methods and updated SuperAdmin logos immediately.
   */
  async enrichLandingPayload(landing: LandingPayload): Promise<LandingPayload> {
    const activeCatalog = await this.listActive();
    return {
      ...landing,
      footerConfig: {
        ...landing.footerConfig,
        catalogSnapshot: activeCatalog,
      },
    };
  },

  async create(input: {
    id?: string;
    label: string;
    logoUrl?: string | null;
  }): Promise<{ success: boolean; message: string; method?: PaymentMethodDefinition }> {
    const cleanLabel = input.label.trim().slice(0, 60);
    if (!cleanLabel) {
      return { success: false, message: "Ingresa el nombre del medio de pago." };
    }

    const cleanId = normalizePaymentMethodSlugId(input.id?.trim() || cleanLabel);
    if (!isValidPaymentMethodId(cleanId)) {
      return {
        success: false,
        message: "El código identificador solo permite letras minúsculas, números y guiones.",
      };
    }

    await ensureDefaultPaymentMethodsSeeded();

    const exists = await prisma.paymentMethodAsset.findUnique({
      where: { id: cleanId },
      select: { id: true },
    });
    if (exists) {
      return {
        success: false,
        message: `Ya existe un medio de pago con el identificador "${cleanId}".`,
      };
    }

    const maxRow = await prisma.paymentMethodAsset.aggregate({
      _max: { sortOrder: true },
    });
    const nextSort = (maxRow._max.sortOrder ?? -1) + 1;

    const created = await prisma.paymentMethodAsset.create({
      data: {
        id: cleanId,
        label: cleanLabel,
        logoUrl: input.logoUrl?.trim() || null,
        isActive: true,
        isSystem: false,
        sortOrder: nextSort,
      },
    });

    return {
      success: true,
      message: `Medio de pago "${created.label}" creado.`,
      method: mapRowToDefinition(created),
    };
  },

  async update(
    id: string,
    patch: {
      label?: string;
      logoUrl?: string | null;
      isActive?: boolean;
      sortOrder?: number;
    }
  ): Promise<{ success: boolean; message: string; method?: PaymentMethodDefinition }> {
    await ensureDefaultPaymentMethodsSeeded();

    const existing = await prisma.paymentMethodAsset.findUnique({ where: { id } });
    if (!existing) {
      return { success: false, message: "Medio de pago no encontrado." };
    }

    const nextLabel =
      typeof patch.label === "string" ? patch.label.trim().slice(0, 60) : existing.label;
    if (!nextLabel) {
      return { success: false, message: "El nombre no puede estar vacío." };
    }

    const updated = await prisma.paymentMethodAsset.update({
      where: { id },
      data: {
        label: nextLabel,
        ...(patch.logoUrl !== undefined
          ? { logoUrl: patch.logoUrl?.trim() || null }
          : {}),
        ...(typeof patch.isActive === "boolean" ? { isActive: patch.isActive } : {}),
        ...(typeof patch.sortOrder === "number" ? { sortOrder: patch.sortOrder } : {}),
      },
    });

    return {
      success: true,
      message: "Medio de pago actualizado.",
      method: mapRowToDefinition(updated),
    };
  },

  async delete(id: string): Promise<{ success: boolean; message: string }> {
    await ensureDefaultPaymentMethodsSeeded();

    const existing = await prisma.paymentMethodAsset.findUnique({ where: { id } });
    if (!existing) {
      return { success: false, message: "Medio de pago no encontrado." };
    }
    if (existing.isSystem) {
      return {
        success: false,
        message: "Los medios base del sistema no se eliminan; puedes desactivarlos si no deseas mostrarlos.",
      };
    }

    await prisma.paymentMethodAsset.delete({ where: { id } });
    return { success: true, message: `Medio de pago "${existing.label}" eliminado.` };
  },
};
