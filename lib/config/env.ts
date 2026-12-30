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

function parseOrigin(url: string): string {
  if (!url) return "";
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.origin : "";
  } catch {
    return "";
  }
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
];

const DEFAULT_ALLOWED_EXTENSIONS = ["jpg", "jpeg", "png", "webp", "gif"];

export function getEnv() {
  const storageProviderRaw = (process.env.STORAGE_PROVIDER || "supabase").toLowerCase().trim();
  const storageProvider: StorageProviderType =
    storageProviderRaw === "s3" || storageProviderRaw === "cloudinary"
      ? storageProviderRaw
      : "supabase";

  const umamiUrl = (
    process.env.NEXT_PUBLIC_UMAMI_URL ?? "https://analytics.adamind.cloud"
  )
    .trim()
    .replace(/\/+$/, "");
  const umamiWebsiteId = (
    process.env.NEXT_PUBLIC_UMAMI_WEBSITE_ID ??
    "0ec9c826-272c-47d4-a1f4-6c551aea9978"
  ).trim();

  const gtmId = (process.env.NEXT_PUBLIC_GTM_ID ?? "GTM-TQCGTCN7").trim();
  const gtmAnalyticsId = (process.env.NEXT_PUBLIC_GTM_ANALYTICS_ID ?? "GTM-5S4CNSDL").trim();
  // Keep user-provided data collection OFF in Google Analytics: store carts ask for phones and addresses.
  const gtmAnalyticsOnStores = parseBool(process.env.NEXT_PUBLIC_GTM_ANALYTICS_ON_STORES, true);

  return {
    nodeEnv: process.env.NODE_ENV || "development",
    appUrl: process.env.NEXT_PUBLIC_APP_URL || process.env.BETTER_AUTH_URL || "http://localhost:3000",
    defaultTimezone: process.env.DEFAULT_TIMEZONE || "America/Bogota",
    defaultCountry: process.env.DEFAULT_COUNTRY || "CO",

    database: {
      url: process.env.DATABASE_URL || "",
      directUrl: process.env.DIRECT_URL || process.env.DATABASE_URL || "",
      ssl: parseBool(process.env.DATABASE_SSL, true),
      sslRejectUnauthorized: parseBool(
        process.env.DATABASE_SSL_REJECT_UNAUTHORIZED,
        process.env.NODE_ENV === "production"
      ),
    },

    auth: {
      secret: process.env.BETTER_AUTH_SECRET || "",
      url: process.env.BETTER_AUTH_URL || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
      sessionMaxAgeSeconds: parseNumber(process.env.AUTH_SESSION_MAX_AGE_SECONDS, 60 * 60 * 24 * 7),
      requireEmailVerification: parseBool(process.env.AUTH_REQUIRE_EMAIL_VERIFICATION, false),
      superadminEmails: parseCsv(process.env.SUPERADMIN_EMAILS).map((e) => e.toLowerCase()),
    },

    email: {
      resendApiKey: process.env.RESEND_API_KEY?.trim() || "",
      from: process.env.RESEND_FROM_EMAIL?.trim() || "Lumbral <onboarding@resend.dev>",
      passwordResetTtlMinutes: parseNumber(process.env.PASSWORD_RESET_TTL_MINUTES, 60),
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

    analytics: {
      umamiUrl,
      umamiOrigin: parseOrigin(umamiUrl),
      umamiWebsiteId,
      umamiEnabled: parseBool(
        process.env.NEXT_PUBLIC_UMAMI_ENABLED,
        process.env.NODE_ENV === "production"
      ),
      umamiHeatmapEnabled: parseBool(
        process.env.NEXT_PUBLIC_UMAMI_HEATMAP_ENABLED,
        true
      ),
      clarityProjectId: (process.env.NEXT_PUBLIC_CLARITY_PROJECT_ID ?? "zu8pbpz9wk").trim(),
      clarityEnabled: parseBool(
        process.env.NEXT_PUBLIC_CLARITY_ENABLED,
        process.env.NODE_ENV === "production"
      ),
      gtmHomeIds: [gtmId, gtmAnalyticsId].filter(Boolean),
      gtmStoreIds: [gtmId, gtmAnalyticsOnStores ? gtmAnalyticsId : ""].filter(Boolean),
      gtmEnabled: parseBool(
        process.env.NEXT_PUBLIC_GTM_ENABLED,
        process.env.NODE_ENV === "production"
      ),
    },
  };
}
