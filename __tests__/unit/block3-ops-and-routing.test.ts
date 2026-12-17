import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockQueryRaw } = vi.hoisted(() => ({
  mockQueryRaw: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    $queryRaw: (...args: unknown[]) => mockQueryRaw(...args),
  },
}));

import { resolveCanonicalRedirectUrl } from "@/lib/routing/canonical-host";
import { redactSensitiveData } from "@/lib/observability/logger";
import { validateProductionEnv } from "@/lib/config/env-check";
import { GET as getHealth } from "@/app/api/health/route";

describe("Block 3 Ops, Canonical Redirect, Healthcheck & Env Validation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("resolveCanonicalRedirectUrl redirects lumbral.store and www hosts to https://lumbral.shop preserving path and query", () => {
    expect(
      resolveCanonicalRedirectUrl(
        new URL("https://lumbral.store/mi-tienda?utm_source=ig"),
        "lumbral.store"
      )
    ).toBe("https://lumbral.shop/mi-tienda?utm_source=ig");

    expect(
      resolveCanonicalRedirectUrl(
        new URL("https://www.lumbral.store/catalogo"),
        "www.lumbral.store:443"
      )
    ).toBe("https://lumbral.shop/catalogo");

    expect(
      resolveCanonicalRedirectUrl(
        new URL("https://www.lumbral.shop/login"),
        "www.lumbral.shop, proxy.internal"
      )
    ).toBe("https://lumbral.shop/login");

    expect(
      resolveCanonicalRedirectUrl(new URL("https://lumbral.shop/"), "lumbral.shop")
    ).toBeNull();

    expect(
      resolveCanonicalRedirectUrl(new URL("http://localhost:3000/login"), "localhost:3000")
    ).toBeNull();
  });

  it("GET /api/health returns 200 ok when DB succeeds and 503 degraded without leaking secrets when DB fails", async () => {
    mockQueryRaw.mockResolvedValueOnce([{ "?column?": 1 }]);
    const okRes = await getHealth();
    expect(okRes.status).toBe(200);
    expect(okRes.headers.get("Cache-Control")).toBe("no-store");
    const okBody = await okRes.json();
    expect(okBody).toEqual(
      expect.objectContaining({
        status: "ok",
        db: "ok",
      })
    );

    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    mockQueryRaw.mockRejectedValueOnce(
      new Error("postgresql://postgres:topsecret@db.internal:5432/lumbral failed")
    );
    const failRes = await getHealth();
    errSpy.mockRestore();

    expect(failRes.status).toBe(503);
    expect(failRes.headers.get("Cache-Control")).toBe("no-store");
    const failText = await failRes.text();
    expect(failText).not.toContain("topsecret");
    expect(failText).not.toContain("db.internal");
    expect(JSON.parse(failText)).toEqual(
      expect.objectContaining({
        status: "degraded",
        db: "error",
      })
    );
  });

  it("redactSensitiveData scrubs passwords, tokens, secrets, authorization, and cookies recursively", () => {
    const redacted = redactSensitiveData({
      userEmail: "owner@tienda.co",
      password: "MyPassword123",
      nested: {
        accessToken: "tok_123",
        headers: {
          authorization: "Bearer secret",
          cookie: "session=abc",
        },
      },
      service_role_key: "srv_xyz",
    }) as Record<string, unknown>;

    expect(redacted.userEmail).toBe("owner@tienda.co");
    expect(redacted.password).toBe("[REDACTED]");
    expect(redacted.service_role_key).toBe("[REDACTED]");
    const nested = redacted.nested as Record<string, unknown>;
    expect(nested.accessToken).toBe("[REDACTED]");
    const headers = nested.headers as Record<string, unknown>;
    expect(headers.authorization).toBe("[REDACTED]");
    expect(headers.cookie).toBe("[REDACTED]");
  });

  it("validateProductionEnv enforces required vars, https, secret strength, and warns on postgres/resend defaults", () => {
    const bad = validateProductionEnv({
      NODE_ENV: "production",
      BETTER_AUTH_SECRET: "replace-with-short",
      NEXT_PUBLIC_APP_URL: "http://lumbral.shop",
      STORAGE_PROVIDER: "supabase",
    });
    expect(bad.ok).toBe(false);
    expect(bad.errors.length).toBeGreaterThanOrEqual(4);

    const warnOnly = validateProductionEnv({
      NODE_ENV: "production",
      DATABASE_URL: "postgresql://postgres:pw@db.railway.internal:5432/railway",
      DIRECT_URL: "postgresql://postgres:pw@db.railway.internal:5432/railway",
      BETTER_AUTH_SECRET: "A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8",
      NEXT_PUBLIC_APP_URL: "https://lumbral.shop",
      BETTER_AUTH_URL: "https://lumbral.shop",
      SUPERADMIN_EMAILS: "admin@lumbral.shop",
      STORAGE_PROVIDER: "supabase",
      NEXT_PUBLIC_SUPABASE_URL: "https://proj.supabase.co",
      SUPABASE_SERVICE_ROLE_KEY: "service-role-val",
      RESEND_FROM_EMAIL: "Lumbral <onboarding@resend.dev>",
    });
    expect(warnOnly.ok).toBe(true);
    expect(warnOnly.warnings.some((w) => w.includes("app_user"))).toBe(true);
    expect(warnOnly.warnings.some((w) => w.includes("onboarding@resend.dev"))).toBe(true);

    const clean = validateProductionEnv({
      NODE_ENV: "production",
      DATABASE_URL: "postgresql://app_user:pw@db.railway.internal:5432/railway",
      DIRECT_URL: "postgresql://postgres:pw@db.railway.internal:5432/railway",
      DATABASE_SSL_REJECT_UNAUTHORIZED: "true",
      BETTER_AUTH_SECRET: "A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8",
      NEXT_PUBLIC_APP_URL: "https://lumbral.shop",
      BETTER_AUTH_URL: "https://lumbral.shop",
      SUPERADMIN_EMAILS: "admin@lumbral.shop",
      STORAGE_PROVIDER: "supabase",
      NEXT_PUBLIC_SUPABASE_URL: "https://proj.supabase.co",
      SUPABASE_SERVICE_ROLE_KEY: "service-role-val",
      RESEND_API_KEY: "re_live_123",
      RESEND_FROM_EMAIL: "Lumbral <no-reply@lumbral.shop>",
      NEXT_PUBLIC_WHATSAPP_NUMBER: "573193035676",
    });
    expect(clean.ok).toBe(true);
    expect(clean.errors).toEqual([]);
    expect(clean.warnings).toEqual([]);
  });
});
