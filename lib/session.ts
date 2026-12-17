import "server-only";
import { cache } from "react";
import { unstable_cache, revalidateTag } from "next/cache";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { withPlatformAdmin } from "@/lib/db/rls";
import type { SessionPayload } from "@/lib/types";

/**
 * Level 1 Cache: Cached Session & Tenant Metadata (60s TTL, immediate invalidation)
 * Eliminates User -> Tenant -> Subscription -> Plan DB queries on repeated requests.
 */
const getCachedPrismaUserSession = (userId: string) =>
  unstable_cache(
    async () => {
      const prismaUser = await withPlatformAdmin((tx) =>
        tx.user.findUnique({
          where: { id: userId },
          include: {
            tenant: {
              include: {
                subscription: {
                  include: { plan: true },
                },
              },
            },
          },
        })
      );

      if (!prismaUser || prismaUser.isBlocked || !prismaUser.tenantId || !prismaUser.tenant) {
        return null;
      }

      const rawKey = prismaUser.tenant.subscription?.plan?.key;
      const planKey = rawKey === "DEMO" ? "DEMO" : "EMPRENDEDOR";
      const planId = prismaUser.tenant.subscription?.planId ?? "";
      const normalizedRole = prismaUser.role === "SUPERADMIN" ? "SUPERADMIN" : "OWNER";

      return {
        userId: prismaUser.id,
        email: prismaUser.email,
        emailVerified: Boolean(prismaUser.emailVerified),
        tenantId: prismaUser.tenantId,
        role: normalizedRole as SessionPayload["role"],
        plan: planKey as SessionPayload["plan"],
        planId,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      };
    },
    [`user-session-meta-${userId}`],
    {
      revalidate: 60,
      tags: [`user-session:${userId}`],
    }
  )();

export function revalidateUserSession(userId: string) {
  try {
    revalidateTag(`user-session:${userId}`, { expire: 0 });
  } catch (error) {
    console.error("Failed to revalidate user session cache:", error);
  }
}

export const getSession = cache(async (): Promise<SessionPayload | null> => {
  try {
    const authSession = await auth.api.getSession({
      headers: await headers(),
    });

    if (!authSession?.user?.id) return null;

    return getCachedPrismaUserSession(authSession.user.id);
  } catch (error) {
    if ((error as { digest?: string } | null)?.digest !== "DYNAMIC_SERVER_USAGE") {
      console.error("Failed to get session:", error);
    }
    return null;
  }
});

export async function createSession() {}

export async function deleteSession() {
  try {
    await auth.api.signOut({
      headers: await headers(),
    });
  } catch {
    // Ignore when no active session cookie is present
  }
}

export async function updateSession() {}
