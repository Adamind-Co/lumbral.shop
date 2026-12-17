export interface EnvCheckResult {
  ok: boolean;
  errors: string[];
  warnings: string[];
}

const DEFAULT_SECRET_PLACEHOLDERS = ["replace-with", "changeme", "ci-testing-secret"];

function hasValue(value: string | undefined): boolean {
  return Boolean(value && value.trim().length > 0);
}

function extractPgUser(connectionString: string | undefined): string | null {
  if (!connectionString) return null;
  try {
    const parsed = new URL(connectionString);
    return parsed.username ? decodeURIComponent(parsed.username) : null;
  } catch {
    return null;
  }
}

/**
 * Validates environment configuration required for a safe Lumbral production deployment.
 */
export function validateProductionEnv(
  envMap: Record<string, string | undefined>
): EnvCheckResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const isProd = (envMap.NODE_ENV || "").trim() === "production";

  const requiredKeys = [
    "DATABASE_URL",
    "DIRECT_URL",
    "BETTER_AUTH_SECRET",
    "NEXT_PUBLIC_APP_URL",
    "BETTER_AUTH_URL",
    "SUPERADMIN_EMAILS",
  ] as const;

  for (const key of requiredKeys) {
    if (!hasValue(envMap[key])) {
      errors.push(`Falta variable requerida: ${key}`);
    }
  }

  const secret = envMap.BETTER_AUTH_SECRET?.trim() ?? "";
  if (secret.length > 0) {
    if (secret.length < 32) {
      errors.push("BETTER_AUTH_SECRET debe tener al menos 32 caracteres.");
    }
    const lowerSecret = secret.toLowerCase();
    if (DEFAULT_SECRET_PLACEHOLDERS.some((p) => lowerSecret.includes(p))) {
      errors.push("BETTER_AUTH_SECRET contiene un valor placeholder inseguro.");
    }
  }

  if (isProd) {
    for (const urlKey of ["NEXT_PUBLIC_APP_URL", "BETTER_AUTH_URL"] as const) {
      const val = envMap[urlKey]?.trim();
      if (val && !val.startsWith("https://")) {
        errors.push(`${urlKey} debe usar HTTPS en producción (https://lumbral.shop).`);
      }
    }
  }

  const storageProvider = (envMap.STORAGE_PROVIDER || "supabase").trim().toLowerCase();
  if (storageProvider === "supabase") {
    if (!hasValue(envMap.NEXT_PUBLIC_SUPABASE_URL) || !hasValue(envMap.SUPABASE_SERVICE_ROLE_KEY)) {
      errors.push(
        "STORAGE_PROVIDER=supabase requiere NEXT_PUBLIC_SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY."
      );
    }
  } else if (storageProvider === "s3") {
    if (
      !hasValue(envMap.S3_ENDPOINT) ||
      !hasValue(envMap.S3_ACCESS_KEY_ID) ||
      !hasValue(envMap.S3_SECRET_ACCESS_KEY) ||
      !hasValue(envMap.STORAGE_PUBLIC_BASE_URL)
    ) {
      errors.push(
        "STORAGE_PROVIDER=s3 requiere S3_ENDPOINT, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY y STORAGE_PUBLIC_BASE_URL."
      );
    }
  } else if (storageProvider === "cloudinary") {
    if (
      !hasValue(envMap.CLOUDINARY_CLOUD_NAME) ||
      !hasValue(envMap.CLOUDINARY_API_KEY) ||
      !hasValue(envMap.CLOUDINARY_API_SECRET)
    ) {
      errors.push(
        "STORAGE_PROVIDER=cloudinary requiere CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY y CLOUDINARY_API_SECRET."
      );
    }
  }

  const dbUser = extractPgUser(envMap.DATABASE_URL);
  if (dbUser && (dbUser === "postgres" || dbUser === "root")) {
    warnings.push(
      `DATABASE_URL usa el usuario "${dbUser}". Para hacer cumplir PostgreSQL RLS en runtime, usa un rol DML-only como "app_user" (y reserva el rol dueño para DIRECT_URL).`
    );
  }

  if (isProd && envMap.DATABASE_SSL_REJECT_UNAUTHORIZED?.trim().toLowerCase() === "false") {
    warnings.push(
      "DATABASE_SSL_REJECT_UNAUTHORIZED=false en producción; actívalo en true si tu PostgreSQL provee certificado verificable."
    );
  }

  if (!hasValue(envMap.RESEND_API_KEY)) {
    warnings.push(
      "RESEND_API_KEY está vacío: no se enviarán correos de bienvenida ni restablecimiento de contraseña."
    );
  }

  const fromEmail = envMap.RESEND_FROM_EMAIL?.trim() ?? "";
  if (fromEmail.includes("onboarding@resend.dev")) {
    warnings.push(
      "RESEND_FROM_EMAIL sigue usando onboarding@resend.dev; configura tu dominio verificado (ej. Lumbral <no-reply@lumbral.shop>)."
    );
  }

  if (!hasValue(envMap.NEXT_PUBLIC_WHATSAPP_NUMBER)) {
    warnings.push(
      "NEXT_PUBLIC_WHATSAPP_NUMBER no está definido (se usará el fallback interno)."
    );
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
  };
}
