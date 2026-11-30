import { prisma } from "@/lib/prisma";

export const templateAssetRepository = {
  /**
   * Returns a map of `templateId -> previewImageUrl` for custom preview images uploaded by superadmin.
   * Safely returns `{}` if the table is not yet migrated in an environment.
   */
  async getAllMap(): Promise<Record<string, string>> {
    try {
      const rows = await prisma.templateAsset.findMany({
        select: { templateId: true, previewImageUrl: true },
      });
      const map: Record<string, string> = {};
      for (const row of rows) {
        if (row.previewImageUrl && row.previewImageUrl.trim()) {
          map[row.templateId] = row.previewImageUrl.trim();
        }
      }
      return map;
    } catch {
      return {};
    }
  },

  async upsertPreviewImage(templateId: string, previewImageUrl: string | null) {
    return prisma.templateAsset.upsert({
      where: { templateId },
      create: {
        templateId,
        previewImageUrl: previewImageUrl?.trim() || null,
      },
      update: {
        previewImageUrl: previewImageUrl?.trim() || null,
      },
    });
  },
};
