import { describe, it, expect, vi, beforeEach } from "vitest";
import fs from "node:fs";
import path from "node:path";

const {
  mockPrisma,
  mockHashPassword,
  mockGetSession,
  mockSendAdminPasswordResetEmail,
  mockSendWelcomeEmail,
} = vi.hoisted(() => {
  const prismaObj = {
    user: {
      findUnique: vi.fn(),
    },
    verification: {
      deleteMany: vi.fn(),
      create: vi.fn(),
      findFirst: vi.fn(),
    },
    account: {
      findFirst: vi.fn(),
      update: vi.fn(),
      create: vi.fn(),
    },
    session: {
      deleteMany: vi.fn(),
    },
    billingEvent: {
      create: vi.fn(),
    },
    $executeRaw: vi.fn().mockResolvedValue(1),
    $transaction: vi.fn(async (cb: (tx: typeof prismaObj) => Promise<unknown>) => cb(prismaObj)),
  };

  return {
    mockPrisma: prismaObj,
    mockHashPassword: vi.fn(async (pwd: string) => `mock-salt:hashed-${pwd}`),
    mockGetSession: vi.fn(),
    mockSendAdminPasswordResetEmail: vi.fn(),
    mockSendWelcomeEmail: vi.fn(),
  };
});

vi.mock("@/lib/prisma", () => ({
  prisma: mockPrisma,
}));

vi.mock("better-auth/crypto", () => ({
  hashPassword: (...args: [string]) => mockHashPassword(...args),
}));

vi.mock("@/lib/session", () => ({
  getSession: () => mockGetSession(),
  revalidateUserSession: vi.fn(),
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

vi.mock("@/lib/email", () => ({
  sendAdminPasswordResetEmail: (...args: unknown[]) => mockSendAdminPasswordResetEmail(...args),
  sendWelcomeEmail: (...args: unknown[]) => mockSendWelcomeEmail(...args),
}));

import { buildAdminPasswordResetEmail, buildWelcomeEmail, escapeHtml } from "@/lib/email/templates";
import {
  ADMIN_RESET_IDENTIFIER_PREFIX,
  consumeAdminPasswordResetTokenAndUpdatePassword,
  createAdminPasswordResetToken,
  hashResetToken,
  validateAdminPasswordResetToken,
} from "@/lib/password-reset";
import { sendPasswordResetEmailAction } from "@/app/actions/platform-admin-accounts";

describe("Transactional Email Templates", () => {
  it("escapes HTML special characters cleanly", () => {
    expect(escapeHtml(`<script>"alert('x')" &</script>`)).toBe(
      "&lt;script&gt;&quot;alert(&#39;x&#39;)&quot; &amp;&lt;/script&gt;"
    );
  });

  it("builds welcome email with escaped user/business info and never includes passwords", () => {
    const rendered = buildWelcomeEmail({
      name: 'Ana <script>alert("1")</script>',
      email: "ana@tienda.co",
      businessName: "Pet & Love",
      loginUrl: "https://luma.co/login",
      storefrontUrl: "https://luma.co/pet-love",
    });

    expect(rendered.subject).toContain("Pet & Love");
    expect(rendered.subject).toContain("Lumbral");
    expect(rendered.html).not.toContain("<script>");
    expect(rendered.html).toContain("&lt;script&gt;");
    expect(rendered.html).toContain("Lumbral");
    expect(rendered.html).toContain("https://luma.co/login");
    expect(rendered.html).toContain("https://luma.co/pet-love");
    expect(rendered.text).toContain("ana@tienda.co");
    expect(rendered.text).toContain("Lumbral");
    expect(rendered.text.toLowerCase()).not.toContain("password:");
  });

  it("builds admin password reset email with reset URL and expiration window", () => {
    const rendered = buildAdminPasswordResetEmail({
      name: "Carlos",
      resetUrl: "https://luma.co/reset-password?token=abc123",
      expiresMinutes: 60,
    });

    expect(rendered.subject).toContain("Restablece tu contraseña en Lumbral");
    expect(rendered.html).toContain("Lumbral");
    expect(rendered.html).toContain("https://luma.co/reset-password?token=abc123");
    expect(rendered.html).toContain("60 minutos");
    expect(rendered.text).toContain("https://luma.co/reset-password?token=abc123");
  });
});

describe("Admin-Only Password Reset Token Service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("stores SHA-256 hash instead of raw token and replaces previous tokens", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: "user-1",
      email: "owner@tienda.co",
      name: "Owner",
      tenant: { subscription: { id: "sub-1" } },
    });
    mockPrisma.verification.create.mockResolvedValue({ id: "ver-1" });

    const created = await createAdminPasswordResetToken({ userId: "user-1" });

    expect(created.verificationId).toBe("ver-1");
    expect(created.rawToken.length).toBeGreaterThanOrEqual(32);
    expect(mockPrisma.verification.deleteMany).toHaveBeenCalledWith({
      where: { identifier: `${ADMIN_RESET_IDENTIFIER_PREFIX}user-1` },
    });
    expect(mockPrisma.verification.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          identifier: `${ADMIN_RESET_IDENTIFIER_PREFIX}user-1`,
          value: hashResetToken(created.rawToken),
        }),
      })
    );
  });

  it("rejects short, missing, or expired reset tokens during validation", async () => {
    expect(await validateAdminPasswordResetToken("")).toEqual({ valid: false });
    expect(await validateAdminPasswordResetToken("short")).toEqual({ valid: false });
    expect(mockPrisma.verification.findFirst).not.toHaveBeenCalled();

    mockPrisma.verification.findFirst.mockResolvedValue(null);
    expect(
      await validateAdminPasswordResetToken("valid-length-token-1234567890-abcdef")
    ).toEqual({ valid: false });
  });

  it("atomically consumes token, hashes password with better-auth/crypto, and revokes sessions", async () => {
    const rawToken = "abcdefghijklmnopqrstuvwxyz123456";
    mockPrisma.verification.findFirst.mockResolvedValue({
      id: "ver-9",
      identifier: `${ADMIN_RESET_IDENTIFIER_PREFIX}user-9`,
      value: hashResetToken(rawToken),
    });
    mockPrisma.verification.deleteMany.mockResolvedValue({ count: 1 });
    mockPrisma.user.findUnique.mockResolvedValue({
      id: "user-9",
      email: "owner@tienda.co",
      tenant: { subscription: { id: "sub-9" } },
    });
    mockPrisma.account.findFirst.mockResolvedValue({ id: "acc-9" });

    const res = await consumeAdminPasswordResetTokenAndUpdatePassword({
      rawToken,
      newPassword: "NewSecret123",
    });

    expect(res).toEqual({ userId: "user-9", email: "owner@tienda.co" });
    expect(mockHashPassword).toHaveBeenCalledWith("NewSecret123");
    expect(mockPrisma.verification.deleteMany).toHaveBeenCalledWith({ where: { id: "ver-9" } });
    expect(mockPrisma.account.update).toHaveBeenCalledWith({
      where: { id: "acc-9" },
      data: { password: "mock-salt:hashed-NewSecret123" },
    });
    expect(mockPrisma.session.deleteMany).toHaveBeenCalledWith({
      where: { userId: "user-9" },
    });
    expect(mockPrisma.billingEvent.create).toHaveBeenCalled();
  });

  it("rejects reuse if token was already deleted concurrently", async () => {
    const rawToken = "abcdefghijklmnopqrstuvwxyz123456";
    mockPrisma.verification.findFirst.mockResolvedValue({
      id: "ver-used",
      identifier: `${ADMIN_RESET_IDENTIFIER_PREFIX}user-9`,
      value: hashResetToken(rawToken),
    });
    mockPrisma.verification.deleteMany.mockResolvedValue({ count: 0 });

    await expect(
      consumeAdminPasswordResetTokenAndUpdatePassword({
        rawToken,
        newPassword: "NewSecret123",
      })
    ).rejects.toThrow(/ya fue utilizado/i);
    expect(mockPrisma.account.update).not.toHaveBeenCalled();
  });
});

describe("SuperAdmin Password Reset Action & Public Reset Guard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("blocks non-superadmin users from sending reset emails", async () => {
    mockGetSession.mockResolvedValue({
      userId: "owner-1",
      email: "owner@tienda.co",
      tenantId: "t-1",
      role: "OWNER",
      plan: "EMPRENDEDOR",
      planId: "p-1",
      expiresAt: new Date(),
    });

    const result = await sendPasswordResetEmailAction({ userId: "user-1" });

    expect(result.success).toBe(false);
    expect(result.message).toMatch(/Acceso denegado/);
    expect(mockSendAdminPasswordResetEmail).not.toHaveBeenCalled();
  });

  it("revokes generated token when Resend fails", async () => {
    mockGetSession.mockResolvedValue({
      userId: "sa-1",
      email: "admin@luma.co",
      tenantId: "t-sys",
      role: "SUPERADMIN",
      plan: "EMPRENDEDOR",
      planId: "p-max",
      expiresAt: new Date(),
    });
    mockPrisma.user.findUnique.mockResolvedValue({
      id: "user-2",
      email: "client@tienda.co",
      name: "Cliente",
      tenant: { subscription: { id: "sub-2" } },
    });
    mockPrisma.verification.create.mockResolvedValue({ id: "ver-fail" });
    mockSendAdminPasswordResetEmail.mockResolvedValue({
      ok: false,
      error: "Domain not verified",
    });

    const result = await sendPasswordResetEmailAction({ userId: "user-2" });

    expect(result.success).toBe(false);
    expect(result.message).toContain("Domain not verified");
    expect(mockPrisma.verification.deleteMany).toHaveBeenCalledWith({
      where: { id: "ver-fail" },
    });
  });

  it("sends password reset email and logs audit event when called by SuperAdmin", async () => {
    mockGetSession.mockResolvedValue({
      userId: "sa-1",
      email: "admin@luma.co",
      tenantId: "t-sys",
      role: "SUPERADMIN",
      plan: "EMPRENDEDOR",
      planId: "p-max",
      expiresAt: new Date(),
    });
    mockPrisma.user.findUnique.mockResolvedValue({
      id: "user-3",
      email: "client@tienda.co",
      name: "Cliente",
      tenant: { subscription: { id: "sub-3" } },
    });
    mockPrisma.verification.create.mockResolvedValue({ id: "ver-ok" });
    mockSendAdminPasswordResetEmail.mockResolvedValue({ ok: true, id: "email-123" });

    const result = await sendPasswordResetEmailAction({ userId: "user-3" });

    expect(result.success).toBe(true);
    expect(result.message).toContain("client@tienda.co");
    expect(mockSendAdminPasswordResetEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "client@tienda.co",
        name: "Cliente",
        resetUrl: expect.stringContaining("/reset-password?token="),
      })
    );
    expect(mockPrisma.billingEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          type: "USER_PASSWORD_RESET_EMAIL_SENT",
        }),
      })
    );
  });

  it("keeps Better Auth public sendResetPassword disabled in lib/auth.ts", () => {
    const authFile = fs.readFileSync(path.join(process.cwd(), "lib", "auth.ts"), "utf8");
    expect(authFile).not.toMatch(/sendResetPassword/);
  });
});
