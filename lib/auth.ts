import "server-only";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { prisma } from "@/lib/prisma";
import { getEnv } from "@/lib/config/env";

const env = getEnv();

export const auth = betterAuth({
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),
  secret: env.auth.secret || undefined,
  baseURL: env.auth.url,
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: env.auth.requireEmailVerification,
    minPasswordLength: 6,
  },
  session: {
    expiresIn: env.auth.sessionMaxAgeSeconds,
    updateAge: 60 * 60 * 24,
  },
  user: {
    additionalFields: {
      tenantId: {
        type: "string",
        required: false,
      },
      role: {
        type: "string",
        required: false,
        defaultValue: "OWNER",
      },
    },
  },
  advanced: {
    useSecureCookies: env.nodeEnv === "production",
  },
  plugins: [nextCookies()],
});

export type AuthInstance = typeof auth;
