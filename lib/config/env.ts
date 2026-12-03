function parseCsv(value: string | undefined): string[] {
  if (!value) return [];
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function parseBool(value: string | undefined, defaultValue: boolean): boolean {
  if (value === undefined || value === "") return defaultValue;
  return value.toLowerCase() === "true" || value === "1";
}

function parseNumber(value: string | undefined, defaultValue: number): number {
  if (value === undefined || value === "") return defaultValue;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : defaultValue;
}

export function requireEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

export type StorageProviderType = "supabase" | "s3" | "cloudinary";

const DEFAULT_ALLOWED_MIME_TYPES = [
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/svg+xml",
];

const DEFAULT_ALLOWED_EXTENSIONS = ["jpg", "jpeg", "png", "webp", "gif", "svg"];

export function getEnv() {
  const storageProviderRaw = (process.env.STORAGE_PROVIDER || "supabase").toLowerCase().trim();
  const storageProvider: StorageProviderType =
    storageProviderRaw === "s3" || storageProviderRaw === "cloudinary"
      ? storageProviderRaw
      : "supabase";

  return {
    nodeEnv: process.env.NODE_ENV || "development",
    appUrl: process.env.NEXT_PUBLIC_APP_URL || process.env.BETTER_AUTH_URL || "http://localhost:3000",
    defaultTimezone: process.env.DEFAULT_TIMEZONE || "America/Bogota",
    defaultCountry: process.env.DEFAULT_COUNTRY || "CO",

    database: {
      url: process.env.DATABASE_URL || "",
      directUrl: process.env.DIRECT_URL || process.env.DATABASE_URL || "",
      ssl: parseBool(process.env.DATABASE_SSL, true),
      sslRejectUnauthorized: parseBool(process.env.DATABASE_SSL_REJECT_UNAUTHORIZED, false),
    },

    auth: {
      secret: process.env.BETTER_AUTH_SECRET || "",
      url: process.env.BETTER_AUTH_URL || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
      sessionMaxAgeSeconds: parseNumber(process.env.AUTH_SESSION_MAX_AGE_SECONDS, 60 * 60 * 24 * 7),
      requireEmailVerification: parseBool(process.env.AUTH_REQUIRE_EMAIL_VERIFICATION, false),
      superadminEmails: parseCsv(process.env.SUPERADMIN_EMAILS).map((e) => e.toLowerCase()),
    },

    storage: {
      provider: storageProvider,
      bucket:
        process.env.STORAGE_BUCKET ||
        process.env.SUPABASE_BUCKET_NAME ||
        process.env.SUPABASE_STORAGE_BUCKET ||
        process.env.NEXT_PUBLIC_SUPABASE_STORAGE_BUCKET ||
        "",
      publicBaseUrl: process.env.STORAGE_PUBLIC_BASE_URL || "",
      maxFileSizeBytes: parseNumber(process.env.STORAGE_MAX_FILE_SIZE_BYTES, 5 * 1024 * 1024),
      allowedMimeTypes:
        parseCsv(process.env.STORAGE_ALLOWED_MIME_TYPES).length > 0
          ? parseCsv(process.env.STORAGE_ALLOWED_MIME_TYPES).map((m) => m.toLowerCase())
          : DEFAULT_ALLOWED_MIME_TYPES,
      allowedExtensions:
        parseCsv(process.env.STORAGE_ALLOWED_EXTENSIONS).length > 0
          ? parseCsv(process.env.STORAGE_ALLOWED_EXTENSIONS).map((e) => e.toLowerCase())
          : DEFAULT_ALLOWED_EXTENSIONS,

      supabase: {
        url: process.env.NEXT_PUBLIC_SUPABASE_URL || "",
        anonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "",
        serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY || "",
      },

      s3: {
        endpoint: process.env.S3_ENDPOINT || "",
        region: process.env.S3_REGION || "auto",
        bucket: process.env.S3_BUCKET || process.env.STORAGE_BUCKET || "",
        accessKeyId: process.env.S3_ACCESS_KEY_ID || "",
        secretAccessKey: process.env.S3_SECRET_ACCESS_KEY || "",
        forcePathStyle: parseBool(process.env.S3_FORCE_PATH_STYLE, false),
      },

      cloudinary: {
        cloudName: process.env.CLOUDINARY_CLOUD_NAME || "",
        apiKey: process.env.CLOUDINARY_API_KEY || "",
        apiSecret: process.env.CLOUDINARY_API_SECRET || "",
        folder: process.env.CLOUDINARY_FOLDER || "luma",
      },
    },

    security: {
      corsAllowedOrigins: parseCsv(process.env.CORS_ALLOWED_ORIGINS),
      imageRemoteHostnames: parseCsv(process.env.IMAGE_REMOTE_HOSTNAMES),
      serverActionAllowedOrigins: parseCsv(process.env.ALLOWED_SERVER_ACTION_ORIGINS),
      allowedDevOrigins: parseCsv(process.env.ALLOWED_DEV_ORIGINS),
    },
  };
}
