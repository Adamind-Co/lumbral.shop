import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { createStorageProvider, StorageConfigurationError } from "@/lib/storage";
import { S3StorageAdapter } from "@/lib/storage/adapters/s3-storage.adapter";
import { CloudinaryStorageAdapter } from "@/lib/storage/adapters/cloudinary-storage.adapter";
import { SupabaseStorageAdapter } from "@/lib/storage/adapters/supabase-storage.adapter";

describe("StorageProvider Factory (Ports & Adapters)", () => {
  const savedEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...savedEnv };
  });

  afterEach(() => {
    process.env = savedEnv;
  });

  it("instantiates S3StorageAdapter when STORAGE_PROVIDER=s3", () => {
    process.env.STORAGE_PROVIDER = "s3";
    process.env.S3_BUCKET = "luma-r2-bucket";
    process.env.S3_ACCESS_KEY_ID = "test-key";
    process.env.S3_SECRET_ACCESS_KEY = "test-secret";
    process.env.STORAGE_PUBLIC_BASE_URL = "https://cdn.luma.co";

    const provider = createStorageProvider();
    expect(provider).toBeInstanceOf(S3StorageAdapter);
    expect(provider.name).toBe("s3");
    expect(provider.getPublicUrl("tenant-1/products/img.png")).toBe(
      "https://cdn.luma.co/tenant-1/products/img.png"
    );
  });

  it("normalizes S3_ENDPOINT bucket path and adds https:// to STORAGE_PUBLIC_BASE_URL when omitted", () => {
    process.env.STORAGE_PROVIDER = "s3";
    process.env.S3_ENDPOINT = "https://abc123.r2.cloudflarestorage.com/luma-storage";
    process.env.S3_BUCKET = "luma-storage";
    process.env.S3_ACCESS_KEY_ID = "test-key";
    process.env.S3_SECRET_ACCESS_KEY = "test-secret";
    process.env.STORAGE_PUBLIC_BASE_URL = "cdn.lumbral.shop";

    const provider = createStorageProvider();
    expect(provider.getPublicUrl("tenant-1/catalogo/img.png")).toBe(
      "https://cdn.lumbral.shop/tenant-1/catalogo/img.png"
    );
  });

  it("instantiates CloudinaryStorageAdapter when STORAGE_PROVIDER=cloudinary", () => {
    process.env.STORAGE_PROVIDER = "cloudinary";
    process.env.CLOUDINARY_CLOUD_NAME = "luma-cloud";
    process.env.CLOUDINARY_API_KEY = "cloud-key";
    process.env.CLOUDINARY_API_SECRET = "cloud-secret";
    process.env.CLOUDINARY_FOLDER = "luma-assets";

    const provider = createStorageProvider();
    expect(provider).toBeInstanceOf(CloudinaryStorageAdapter);
    expect(provider.name).toBe("cloudinary");
    expect(provider.getPublicUrl("tenant-1/products/img.png")).toBe(
      "https://res.cloudinary.com/luma-cloud/image/upload/luma-assets/tenant-1/products/img"
    );
  });

  it("instantiates SupabaseStorageAdapter when STORAGE_PROVIDER=supabase", () => {
    process.env.STORAGE_PROVIDER = "supabase";
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service-role-key";
    process.env.STORAGE_BUCKET = "luma-bucket";

    const provider = createStorageProvider();
    expect(provider).toBeInstanceOf(SupabaseStorageAdapter);
    expect(provider.name).toBe("supabase");
  });

  it("throws when required provider env vars are missing", () => {
    process.env.STORAGE_PROVIDER = "s3";
    delete process.env.S3_BUCKET;
    delete process.env.STORAGE_BUCKET;
    expect(() => createStorageProvider()).toThrow(/S3_BUCKET/);
    expect(StorageConfigurationError).toBeDefined();
  });

  it("configures WHEN_REQUIRED checksum calculation and validation on S3StorageAdapter for R2 compatibility", async () => {
    process.env.STORAGE_PROVIDER = "s3";
    process.env.S3_ENDPOINT = "https://abc123.r2.cloudflarestorage.com";
    process.env.S3_BUCKET = "luma-storage";
    process.env.S3_ACCESS_KEY_ID = "test-key";
    process.env.S3_SECRET_ACCESS_KEY = "test-secret";
    process.env.STORAGE_PUBLIC_BASE_URL = "https://cdn.lumbral.shop";

    const provider = createStorageProvider();
    const s3Config = (
      provider as unknown as {
        client: {
          config: {
            requestChecksumCalculation: () => Promise<string>;
            responseChecksumValidation: () => Promise<string>;
          };
        };
      }
    ).client.config;

    expect(await s3Config.requestChecksumCalculation()).toBe("WHEN_REQUIRED");
    expect(await s3Config.responseChecksumValidation()).toBe("WHEN_REQUIRED");
  });
});
