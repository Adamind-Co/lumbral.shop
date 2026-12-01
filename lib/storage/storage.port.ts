export interface UploadFileInput {
  key: string;
  body: Buffer;
  contentType: string;
  cacheControl?: string;
}

export interface UploadResult {
  key: string;
  publicUrl: string;
  provider: string;
}

export interface StorageProvider {
  readonly name: string;
  upload(input: UploadFileInput): Promise<UploadResult>;
  delete(fileUrlOrKey: string): Promise<boolean>;
  getPublicUrl(key: string): string;
}

export class StorageConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StorageConfigurationError";
  }
}
