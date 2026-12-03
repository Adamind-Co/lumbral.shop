import { createHash } from "crypto";
import { getEnv, requireEnv } from "@/lib/config/env";
import type { StorageProvider, UploadFileInput, UploadResult } from "../storage.port";

export class CloudinaryStorageAdapter implements StorageProvider {
  readonly name = "cloudinary";
  private readonly cloudName: string;
  private readonly apiKey: string;
  private readonly apiSecret: string;
  private readonly baseFolder: string;

  constructor() {
    const env = getEnv();
    this.cloudName = env.storage.cloudinary.cloudName || requireEnv("CLOUDINARY_CLOUD_NAME");
    this.apiKey = env.storage.cloudinary.apiKey || requireEnv("CLOUDINARY_API_KEY");
    this.apiSecret = env.storage.cloudinary.apiSecret || requireEnv("CLOUDINARY_API_SECRET");
    this.baseFolder = env.storage.cloudinary.folder;
  }

  private sign(params: Record<string, string>): string {
    const sorted = Object.keys(params)
      .sort()
      .map((k) => `${k}=${params[k]}`)
      .join("&");
    return createHash("sha1").update(`${sorted}${this.apiSecret}`).digest("hex");
  }

  private normalizePublicId(key: string): string {
    const stripped = key.replace(/\.[^/.]+$/, "").replace(/^\/+/, "");
    return this.baseFolder ? `${this.baseFolder}/${stripped}` : stripped;
  }

  async upload(input: UploadFileInput): Promise<UploadResult> {
    const timestamp = String(Math.floor(Date.now() / 1000));
    const publicId = this.normalizePublicId(input.key);
    const signature = this.sign({ public_id: publicId, timestamp });

    const formData = new FormData();
    formData.append("file", new Blob([new Uint8Array(input.body)], { type: input.contentType }));
    formData.append("api_key", this.apiKey);
    formData.append("timestamp", timestamp);
    formData.append("public_id", publicId);
    formData.append("signature", signature);

    const response = await fetch(
      `https://api.cloudinary.com/v1_1/${this.cloudName}/image/upload`,
      { method: "POST", body: formData }
    );

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Cloudinary upload failed: ${errorText}`);
    }

    const payload = (await response.json()) as { secure_url: string; public_id: string };
    return {
      key: payload.public_id,
      publicUrl: payload.secure_url,
      provider: this.name,
    };
  }

  async delete(fileUrlOrKey: string): Promise<boolean> {
    const publicId = this.extractPublicId(fileUrlOrKey);
    if (!publicId) return false;

    const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = this.sign({ public_id: publicId, timestamp });

    const formData = new FormData();
    formData.append("public_id", publicId);
    formData.append("api_key", this.apiKey);
    formData.append("timestamp", timestamp);
    formData.append("signature", signature);

    const response = await fetch(
      `https://api.cloudinary.com/v1_1/${this.cloudName}/image/destroy`,
      { method: "POST", body: formData }
    );

    if (!response.ok) return false;
    const result = (await response.json()) as { result?: string };
    return result.result === "ok" || result.result === "not found";
  }

  getPublicUrl(key: string): string {
    const publicBaseUrl = getEnv().storage.publicBaseUrl;
    if (publicBaseUrl) {
      return `${publicBaseUrl.replace(/\/$/, "")}/${key.replace(/^\//, "")}`;
    }
    return `https://res.cloudinary.com/${this.cloudName}/image/upload/${this.normalizePublicId(key)}`;
  }

  private extractPublicId(fileUrlOrKey: string): string {
    if (!fileUrlOrKey.startsWith("http")) {
      return this.normalizePublicId(fileUrlOrKey);
    }
    const marker = "/image/upload/";
    const idx = fileUrlOrKey.indexOf(marker);
    if (idx === -1) return "";
    let rest = fileUrlOrKey.substring(idx + marker.length);
    rest = rest.replace(/^v\d+\//, "");
    return rest.replace(/\.[^/.]+$/, "");
  }
}
