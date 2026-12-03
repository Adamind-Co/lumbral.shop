import { getEnv } from "@/lib/config/env";
import { CloudinaryStorageAdapter } from "./adapters/cloudinary-storage.adapter";
import { S3StorageAdapter } from "./adapters/s3-storage.adapter";
import { SupabaseStorageAdapter } from "./adapters/supabase-storage.adapter";
import { StorageConfigurationError, type StorageProvider } from "./storage.port";

export type { StorageProvider, UploadFileInput, UploadResult } from "./storage.port";
export { StorageConfigurationError } from "./storage.port";

let cachedProvider: { type: string; instance: StorageProvider } | null = null;

export function createStorageProvider(): StorageProvider {
  const providerType = getEnv().storage.provider;

  switch (providerType) {
    case "supabase":
      return new SupabaseStorageAdapter();
    case "s3":
      return new S3StorageAdapter();
    case "cloudinary":
      return new CloudinaryStorageAdapter();
    default:
      throw new StorageConfigurationError(`Unsupported STORAGE_PROVIDER: ${providerType}`);
  }
}

export function getStorageProvider(): StorageProvider {
  const providerType = getEnv().storage.provider;
  if (!cachedProvider || cachedProvider.type !== providerType) {
    cachedProvider = {
      type: providerType,
      instance: createStorageProvider(),
    };
  }
  return cachedProvider.instance;
}
