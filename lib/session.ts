import "server-only";
import { cache } from "react";
import { unstable_cache, revalidateTag } from "next/cache";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { withPlatformAdmin } from "@/lib/db/rls";
import { isSuperAdminEmail } from "@/lib/admin-auth";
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
          select: {
            id: true,
            email: true,
            emailVerified: true,
            isBlocked: true,
            tenantId: true,
            role: true,
            tenantRoleId: true,
            tenant: {
              select: {
                id: true,
                subscription: {
                  select: {
                    planId: true,
                    plan: { select: { key: true } },
                  },
                },
              },
            },
          },
        })
      );

      if (!prismaUser || prismaUser.isBlocked) {
        return null;
      }

      const normalizedRole = prismaUser.role === "SUPERADMIN" ? "SUPERADMIN" : "OWNER";
      const isPlatformAdmin =
        normalizedRole === "SUPERADMIN" ||
        (Boolean(prismaUser.emailVerified) && isSuperAdminEmail(prismaUser.email));

      if (!isPlatformAdmin && (!prismaUser.tenantId || !prismaUser.tenant)) {
        return null;
      }

      const rawKey = prismaUser.tenant?.subscription?.plan?.key;
      const planKey = rawKey === "DEMO" ? "DEMO" : "EMPRENDEDOR";
      const planId = prismaUser.tenant?.subscription?.planId ?? "";

      return {
        userId: prismaUser.id,
        email: prismaUser.email,
        emailVerified: Boolean(prismaUser.emailVerified),
        tenantId: prismaUser.tenantId ?? "",
        tenantRoleId: prismaUser.tenantRoleId ?? null,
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
