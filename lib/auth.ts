import "server-only";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { prisma } from "@/lib/prisma";
import { withPlatformAdmin } from "@/lib/db/rls";
import { getEnv } from "@/lib/config/env";

const env = getEnv();

if (
  env.nodeEnv === "production" &&
  process.env.NEXT_PHASE !== "phase-production-build" &&
  env.auth.secret.length < 32
) {
  throw new Error(
    "BETTER_AUTH_SECRET must be configured with at least 32 characters in production."
  );
}

const trustedOrigins = Array.from(
  new Set([
    ...env.security.corsAllowedOrigins,
    env.auth.url,
    env.appUrl,
    "https://lumbral.shop",
    "https://www.lumbral.shop",
    "https://lumbral.store",
    "https://www.lumbral.store",
  ].filter(Boolean))
);

export const auth = betterAuth({
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),
  secret: env.auth.secret || undefined,
  baseURL: env.auth.url,
  trustedOrigins,
  emailAndPassword: {
    enabled: true,
    disableSignUp: true,
    requireEmailVerification: env.auth.requireEmailVerification,
    minPasswordLength: 8,
  },
  session: {
    expiresIn: env.auth.sessionMaxAgeSeconds,
    updateAge: 60 * 60 * 24,
    cookieCache: {
      enabled: true,
      maxAge: 5 * 60,
    },
  },
  user: {
    additionalFields: {
      tenantId: {
        type: "string",
        required: false,
        input: false,
      },
      role: {
        type: "string",
        required: false,
        defaultValue: "OWNER",
        input: false,
      },
    },
  },
  databaseHooks: {
    user: {
      create: {
        before: async () => {
          // Public self-registration is disabled (invite-only onboarding via SuperAdmin)
          return false;
        },
      },
      update: {
        before: async (userData) => {
          const sanitized = { ...userData };
          delete sanitized.role;
          delete sanitized.tenantId;
          delete sanitized.isBlocked;
          delete sanitized.blockedAt;
          delete sanitized.blockedReason;
          return { data: sanitized };
        },
      },
    },
    session: {
      create: {
        before: async (session) => {
          const dbUser = await withPlatformAdmin((tx) =>
            tx.user.findUnique({
              where: { id: session.userId },
              select: { isBlocked: true },
            })
          );
          if (!dbUser || dbUser.isBlocked) {
            return false;
          }
        },
      },
    },
  },
  advanced: {
    useSecureCookies: env.nodeEnv === "production",
  },
  plugins: [nextCookies()],
});

export type AuthInstance = typeof auth;
