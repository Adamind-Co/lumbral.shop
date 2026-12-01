import "server-only";
import { cache } from "react";
import { unstable_cache, revalidateTag } from "next/cache";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import type { SessionPayload } from "@/lib/types";

/**
 * Level 1 Cache: Cached Session & Tenant Metadata (1 hour TTL)
 * Eliminates User -> Tenant -> Subscription -> Plan DB queries on repeated requests.
 */
const getCachedPrismaUserSession = (userId: string) =>
  unstable_cache(
    async () => {
      const prismaUser = await prisma.user.findUnique({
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
      });

      if (!prismaUser || !prismaUser.tenantId || !prismaUser.tenant) {
        return null;
      }

      const planKey = prismaUser.tenant.subscription?.plan?.key ?? "EMPRENDEDOR";
      const planId = prismaUser.tenant.subscription?.planId ?? "";

      return {
        userId: prismaUser.id,
        email: prismaUser.email,
        tenantId: prismaUser.tenantId,
        role: prismaUser.role as SessionPayload["role"],
        plan: planKey as SessionPayload["plan"],
        planId,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      };
    },
    [`user-session-meta-${userId}`],
    {
      revalidate: 3600,
      tags: [`user-session:${userId}`],
    }
  )();

export function revalidateUserSession(userId: string) {
  try {
    revalidateTag(`user-session:${userId}`, "default");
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
