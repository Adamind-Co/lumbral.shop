import { createClient } from "@supabase/supabase-js";
import { getEnv, requireEnv } from "@/lib/config/env";
import type { StorageProvider, UploadFileInput, UploadResult } from "../storage.port";

export class SupabaseStorageAdapter implements StorageProvider {
  readonly name = "supabase";
  private readonly bucket: string;
  private readonly url: string;
  private readonly key: string;
  private bucketEnsured = false;

  constructor() {
    const env = getEnv();
    this.url = env.storage.supabase.url || requireEnv("NEXT_PUBLIC_SUPABASE_URL");
    this.key =
      env.storage.supabase.serviceRoleKey ||
      env.storage.supabase.anonKey ||
      requireEnv("SUPABASE_SERVICE_ROLE_KEY");
    this.bucket = env.storage.bucket || requireEnv("STORAGE_BUCKET");
  }

  private getClient() {
    return createClient(this.url, this.key);
  }

  private async ensurePublicBucket() {
    if (this.bucketEnsured) return;
    const client = this.getClient();
    const { data: existingBucket } = await client.storage.getBucket(this.bucket);
    if (!existingBucket) {
      await client.storage.createBucket(this.bucket, { public: true });
    } else if (!existingBucket.public) {
      await client.storage.updateBucket(this.bucket, { public: true });
    }
    this.bucketEnsured = true;
  }

  async upload(input: UploadFileInput): Promise<UploadResult> {
    await this.ensurePublicBucket();
    const client = this.getClient();

    const { error } = await client.storage.from(this.bucket).upload(input.key, input.body, {
      contentType: input.contentType,
      cacheControl: input.cacheControl ?? "3600",
      upsert: true,
    });

    if (error) {
      throw new Error(`Supabase upload failed: ${error.message}`);
    }

    return {
      key: input.key,
      publicUrl: this.getPublicUrl(input.key),
      provider: this.name,
    };
  }

  async delete(fileUrlOrKey: string): Promise<boolean> {
    const { bucket, filePath } = this.extractBucketAndPath(fileUrlOrKey);
    const client = this.getClient();
    const { error } = await client.storage.from(bucket).remove([filePath]);
    return !error;
  }

  getPublicUrl(key: string): string {
    const publicBaseUrl = getEnv().storage.publicBaseUrl;
    if (publicBaseUrl) {
      return `${publicBaseUrl.replace(/\/$/, "")}/${key.replace(/^\//, "")}`;
    }
    const { data } = this.getClient().storage.from(this.bucket).getPublicUrl(key);
    return data.publicUrl;
  }

  private extractBucketAndPath(fileUrlOrKey: string): { bucket: string; filePath: string } {
    const publicPrefix = "/storage/v1/object/public/";
    const idx = fileUrlOrKey.indexOf(publicPrefix);
    if (idx !== -1) {
      const rest = fileUrlOrKey.substring(idx + publicPrefix.length);
      const slashIdx = rest.indexOf("/");
      if (slashIdx !== -1) {
        const parsedBucket = rest.substring(0, slashIdx);
        if (parsedBucket !== this.bucket) {
          throw new Error("Cross-bucket deletion is not permitted.");
        }
        return {
          bucket: this.bucket,
          filePath: rest.substring(slashIdx + 1),
        };
      }
    }
    return { bucket: this.bucket, filePath: fileUrlOrKey };
  }
}
