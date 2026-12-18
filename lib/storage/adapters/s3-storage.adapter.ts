import { DeleteObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getEnv, requireEnv } from "@/lib/config/env";
import type { StorageProvider, UploadFileInput, UploadResult } from "../storage.port";

/**
 * S3-compatible adapter supporting Cloudflare R2, Railway Buckets, AWS S3 and MinIO.
 */
export class S3StorageAdapter implements StorageProvider {
  readonly name = "s3";
  private readonly client: S3Client;
  private readonly bucket: string;
  private readonly publicBaseUrl: string;

  constructor() {
    const env = getEnv();
    const rawEndpoint = env.storage.s3.endpoint.trim() || undefined;
    const region = env.storage.s3.region.trim() || "auto";
    this.bucket = (env.storage.s3.bucket || requireEnv("S3_BUCKET")).trim();
    const accessKeyId = (env.storage.s3.accessKeyId || requireEnv("S3_ACCESS_KEY_ID")).trim();
    const secretAccessKey = (env.storage.s3.secretAccessKey || requireEnv("S3_SECRET_ACCESS_KEY")).trim();
    const rawPublicBase = (env.storage.publicBaseUrl || requireEnv("STORAGE_PUBLIC_BASE_URL")).trim();

    // Strip any accidental bucket path suffix from S3_ENDPOINT (e.g. https://...r2.cloudflarestorage.com/my-bucket)
    const endpoint = rawEndpoint ? this.normalizeEndpoint(rawEndpoint) : undefined;
    // Ensure STORAGE_PUBLIC_BASE_URL always includes protocol so browsers & next/image never treat it as relative
    this.publicBaseUrl = this.normalizePublicBaseUrl(rawPublicBase);

    this.client = new S3Client({
      region,
      endpoint,
      forcePathStyle: env.storage.s3.forcePathStyle,
      requestChecksumCalculation: "WHEN_REQUIRED",
      responseChecksumValidation: "WHEN_REQUIRED",
      credentials: {
        accessKeyId,
        secretAccessKey,
      },
    });
  }

  private normalizeEndpoint(rawEndpoint: string): string {
    const trimmed = rawEndpoint.trim();
    const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    try {
      return new URL(withProtocol).origin;
    } catch {
      return trimmed.replace(/\/+$/, "");
    }
  }

  private normalizePublicBaseUrl(rawUrl: string): string {
    const trimmed = rawUrl.trim().replace(/\/+$/, "");
    return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  }

  async upload(input: UploadFileInput): Promise<UploadResult> {
    const normalizedKey = input.key.replace(/^\/+/, "");

    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: normalizedKey,
        Body: input.body,
        ContentType: input.contentType,
        CacheControl: input.cacheControl ?? "public, max-age=3600",
      })
    );

    return {
      key: normalizedKey,
      publicUrl: this.getPublicUrl(normalizedKey),
      provider: this.name,
    };
  }

  async delete(fileUrlOrKey: string): Promise<boolean> {
    const key = this.extractKey(fileUrlOrKey);
    if (!key) return false;

    await this.client.send(
      new DeleteObjectCommand({
        Bucket: this.bucket,
        Key: key,
      })
    );
    return true;
  }

  getPublicUrl(key: string): string {
    const base = this.publicBaseUrl.replace(/\/$/, "");
    return `${base}/${key.replace(/^\/+/, "")}`;
  }

  private extractKey(fileUrlOrKey: string): string {
    const base = this.publicBaseUrl.replace(/\/$/, "");
    if (fileUrlOrKey.startsWith(base)) {
      return fileUrlOrKey.slice(base.length).replace(/^\/+/, "");
    }
    if (fileUrlOrKey.startsWith("http")) {
      try {
        return new URL(fileUrlOrKey).pathname.replace(/^\/+/, "");
      } catch {
        return fileUrlOrKey;
      }
    }
    return fileUrlOrKey.replace(/^\/+/, "");
  }
}
