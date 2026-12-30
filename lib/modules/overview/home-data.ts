import "server-only";
import { withTenant } from "@/lib/db/rls";
import { schedulingRepository } from "@/lib/modules/scheduling/scheduling.repository";
import { localDaysRange, startOfWeek, toDateKey } from "@/lib/time/zoned";
import { summarizeAgenda, type StockAttention, type TodayAgenda } from "./attention";

const NAMED_PRODUCTS = 2;

/** Home must open even if one of its blocks cannot be read: null means "unavailable". */
async function orNull<T>(label: string, load: () => Promise<T>): Promise<T | null> {
  try {
    return await load();
  } catch (error) {
    console.error(`[inicio] ${label}`, error);
    return null;
  }
}

export function loadTodayAgenda(tenantId: string, timeZone: string, now: Date): Promise<TodayAgenda | null> {
  return orNull("agenda", async () => {
    const today = toDateKey(now, timeZone);
    const [week, pending] = await Promise.all([
      schedulingRepository.listAppointments(tenantId, localDaysRange(startOfWeek(today), today, timeZone)),
      schedulingRepository.listUpcomingPending(tenantId, now),
    ]);
    return summarizeAgenda(week, pending, now, timeZone);
  });
}

/** Same thresholds as the Inventario screen, without loading every balance. */
export function loadStockAttention(tenantId: string): Promise<StockAttention | null> {
  return orNull("stock", () =>
    withTenant(tenantId, async (tx) => {
      const rule = await tx.inventoryAlertRule.findUnique({
        where: { tenantId },
        select: { lowStockEnabled: true, defaultMinStock: true },
      });
      if (rule && !rule.lowStockEnabled) return { outCount: 0, lowCount: 0, out: [], low: [] };

      const tracked = {
        tenantId,
        deletedAt: null,
        status: "ACTIVE",
        trackInventory: true,
        productType: { not: "SERVICE" },
      };
      const outWhere = { ...tracked, stockAvailable: { lte: 0 } };
      const lowWhere = {
        ...tracked,
        stockAvailable: { gt: 0 },
        OR: [
          { minStockAlert: null, stockAvailable: { lte: rule?.defaultMinStock ?? 5 } },
          { stockAvailable: { lte: tx.product.fields.minStockAlert } },
        ],
      };
      const [outCount, lowCount, out, low] = await Promise.all([
        tx.product.count({ where: outWhere }),
        tx.product.count({ where: lowWhere }),
        tx.product.findMany({ where: outWhere, select: { name: true }, orderBy: { name: "asc" }, take: NAMED_PRODUCTS }),
        tx.product.findMany({
          where: lowWhere,
          select: { name: true, stockAvailable: true },
          orderBy: { stockAvailable: "asc" },
          take: NAMED_PRODUCTS,
        }),
      ]);
      return {
        outCount,
        lowCount,
        out: out.map((p) => p.name),
        low: low.map((p) => ({ name: p.name, available: Number(p.stockAvailable) })),
      };
    })
  );
}
