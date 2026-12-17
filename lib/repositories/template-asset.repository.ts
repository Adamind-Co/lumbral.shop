import { withPlatformAdmin, withPublicStorefront } from "@/lib/db/rls";

export interface TemplateAssetSettings {
  previewImages: Record<string, string>;
  disabledIds: string[];
}

export const templateAssetRepository = {
  /**
   * Returns a map of `templateId -> previewImageUrl` for custom preview images uploaded by superadmin.
   * Safely returns `{}` if the table is not yet migrated in an environment.
   */
  async getAllMap(): Promise<Record<string, string>> {
    try {
      const rows = await withPublicStorefront(null, (tx) =>
        tx.templateAsset.findMany({
          select: { templateId: true, previewImageUrl: true },
        })
      );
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

  /**
   * Returns both custom preview image URLs and disabled template IDs in a single query.
   */
  async getAllSettings(): Promise<TemplateAssetSettings> {
    try {
      const rows = await withPublicStorefront(null, (tx) =>
        tx.templateAsset.findMany({
          select: { templateId: true, previewImageUrl: true, isEnabled: true },
        })
      );
      const previewImages: Record<string, string> = {};
      const disabledIds: string[] = [];
      for (const row of rows) {
        if (row.previewImageUrl && row.previewImageUrl.trim()) {
          previewImages[row.templateId] = row.previewImageUrl.trim();
        }
        if (row.isEnabled === false) {
          disabledIds.push(row.templateId);
        }
      }
      return { previewImages, disabledIds };
    } catch {
      const previewImages = await this.getAllMap();
      return { previewImages, disabledIds: [] };
    }
  },

  async getDisabledTemplateIds(): Promise<string[]> {
    try {
      const rows = await withPublicStorefront(null, (tx) =>
        tx.templateAsset.findMany({
          where: { isEnabled: false },
          select: { templateId: true },
        })
      );
      return rows.map((r) => r.templateId);
    } catch {
      return [];
    }
  },

  async isTemplateEnabled(templateId: string): Promise<boolean> {
    try {
      const row = await withPublicStorefront(null, (tx) =>
        tx.templateAsset.findUnique({
          where: { templateId },
          select: { isEnabled: true },
        })
      );
      return row ? row.isEnabled : true;
    } catch {
      return true;
    }
  },

  async upsertPreviewImage(templateId: string, previewImageUrl: string | null) {
    return withPlatformAdmin((tx) =>
      tx.templateAsset.upsert({
        where: { templateId },
        create: {
          templateId,
          previewImageUrl: previewImageUrl?.trim() || null,
        },
        update: {
          previewImageUrl: previewImageUrl?.trim() || null,
        },
      })
    );
  },

  async setTemplateEnabled(templateId: string, isEnabled: boolean) {
    return withPlatformAdmin((tx) =>
      tx.templateAsset.upsert({
        where: { templateId },
        create: {
          templateId,
          isEnabled,
        },
        update: {
          isEnabled,
        },
      })
    );
  },
};
