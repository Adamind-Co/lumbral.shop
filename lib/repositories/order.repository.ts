import { prisma } from "@/lib/prisma";
import { getEnv } from "@/lib/config/env";
import type { CreateOrderDto, OrderWithItems, TableSession, OrderStatus, TableStatus } from "@/lib/types";
import { ORDER_STATUSES } from "@/lib/types";

export interface OrderRepository {
  create(data: CreateOrderDto): Promise<{ id: string; orderNumber: number }>;
  findByTenant(tenantId: string, limit?: number): Promise<OrderWithItems[]>;
  findByTable(tableId: string): Promise<OrderWithItems[]>;
  findActiveByTenant(tenantId: string): Promise<OrderWithItems[]>;
  findById(orderId: string): Promise<OrderWithItems | null>;
  updateStatus(orderId: string, status: OrderStatus, changedById?: string, cancellationReason?: string): Promise<void>;
  batchUpdateStatus(items: Array<{ orderId: string; status: OrderStatus }>, changedById?: string): Promise<void>;
  getTableSession(tableId: string): Promise<TableSession>;
  togglePriority(orderId: string, isPriority?: boolean): Promise<any>;
  reportIncident(orderId: string, incidentNote: string): Promise<any>;
  updateItemStatus(itemId: string, status: string): Promise<any>;
}

async function getNextOrderNumber(tenantId: string): Promise<number> {
  const last = await prisma.order.findFirst({
    where: { tenantId },
    orderBy: { orderNumber: "desc" },
    select: { orderNumber: true },
  });
  return (last?.orderNumber ?? 0) + 1;
}

function getTenantTimeComponents(date: Date, timeZone = getEnv().defaultTimezone) {
  const dateStr = date.toLocaleString("en-US", { timeZone });
  const localDate = new Date(dateStr);
  return {
    hourOfDay: localDate.getHours(),
    dayOfWeek: localDate.getDay(),
  };
}

function mapOrderToDto(order: any): OrderWithItems {
  const nowMs = Date.now();
  const createdAtMs = new Date(order.createdAt).getTime();
  const preparingAtMs = order.preparingAt ? new Date(order.preparingAt).getTime() : createdAtMs;
  const targetMinutes = order.targetPrepTimeMinutes || 12;
  const targetSec = targetMinutes * 60;

  let elapsedSec = 0;
  if (order.status === "READY" || order.status === "DELIVERED") {
    if (typeof order.actualPrepTimeSeconds === "number" && order.actualPrepTimeSeconds > 0) {
      elapsedSec = order.actualPrepTimeSeconds;
    } else if (order.readyAt) {
      elapsedSec = Math.max(0, Math.floor((new Date(order.readyAt).getTime() - preparingAtMs) / 1000));
    } else {
      elapsedSec = Math.max(0, Math.floor((nowMs - createdAtMs) / 1000));
    }
  } else {
    // PENDING or PREPARING
    elapsedSec = Math.max(0, Math.floor((nowMs - createdAtMs) / 1000));
  }

  const isBreached = Boolean(order.wasSlaBreached) || elapsedSec > targetSec;

  return {
    id: order.id,
    orderNumber: order.orderNumber,
    type: order.type,
    status: order.status,
    createdAt: order.createdAt,
    customerName: order.customerName,
    customerPhone: order.customerPhone ?? null,
    deliveryAddress: order.deliveryAddress ?? null,
    deliveryNotes: order.deliveryNotes ?? null,
    tableId: order.tableId ?? null,
    tableName: order.table?.name ?? null,
    isPriority: order.isPriority ?? false,
    targetPrepTimeMinutes: targetMinutes,
    incidentNote: order.incidentNote ?? null,

    // Lifecycle Milestones & Telemetry
    preparingAt: order.preparingAt ?? null,
    readyAt: order.readyAt ?? null,
    deliveredAt: order.deliveredAt ?? null,
    cancelledAt: order.cancelledAt ?? null,
    actualPrepTimeSeconds: order.actualPrepTimeSeconds ?? null,
    actualTotalTimeSeconds: order.actualTotalTimeSeconds ?? null,
    wasSlaBreached: isBreached,
    cancellationReason: order.cancellationReason ?? null,

    items: order.items.map((item: any) => ({
      id: item.id,
      name: item.productName ?? item.name,
      price: item.price,
      quantity: item.quantity,
      notes: item.notes,
      status: item.status ?? "PENDING",
      station: item.station ?? null,
      preparingAt: item.preparingAt ?? null,
      readyAt: item.readyAt ?? null,
      prepTimeSeconds: item.prepTimeSeconds ?? null,
      modifiersJson: item.modifiersJson,
      subtotal: item.subtotal,
    })),
    statusHistory: [],
    total: order.total,
    notes: order.notes,
  };
}

const orderInclude = {
  items: true,
};

const orderIncludeWithHistory = {
  items: true,
};

export const orderRepository: OrderRepository = {
  async create(data) {
    const orderNumber = await getNextOrderNumber(data.tenantId);

    // Fetch products for price snapshot
    const productIds = data.items.map((i) => i.menuItemId);
    const products = await prisma.product.findMany({
      where: { id: { in: productIds } },
      select: { id: true, name: true, price: true },
    });
    const productMap = new Map(products.map((m) => [m.id, m]));

    let subtotal = 0;
    const orderItems = data.items.map((item) => {
      const product = productMap.get(item.menuItemId);
      if (!product) throw new Error(`Product ${item.menuItemId} not found`);
      const extraPrice = item.modifiers?.reduce((sum, mod) => sum + mod.priceExtra, 0) || 0;
      const unitPrice = product.price + extraPrice;
      const itemSubtotal = unitPrice * item.quantity;
      subtotal += itemSubtotal;
      return {
        productId: item.menuItemId,
        productName: product.name,
        price: product.price,
        quantity: item.quantity,
        notes: item.notes ?? null,
        modifiersJson: item.modifiers ? JSON.stringify(item.modifiers) : null,
        subtotal: itemSubtotal,
      };
    });

    const order = await prisma.order.create({
      data: {
        tenantId: data.tenantId,
        type: data.type,
        customerName: data.customerName ?? null,
        customerPhone: data.customerPhone ?? null,
        deliveryAddress: data.deliveryAddress ?? null,
        deliveryNotes: data.deliveryNotes ?? null,
        notes: data.notes ?? null,
        orderNumber,
        subtotal,
        total: subtotal,
        status: "PENDING",
        items: { create: orderItems },
      },
      select: { id: true, orderNumber: true },
    });

    return order;
  },

  async findByTenant(tenantId, limit = 100) {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const orders = await prisma.order.findMany({
      where: {
        tenantId,
        OR: [
          // All active orders in kitchen flow
          { status: { in: ["PENDING", "PREPARING", "READY"] } },
          // Delivered or cancelled orders from TODAY only
          {
            status: { in: ["DELIVERED", "CANCELLED"] },
            createdAt: { gte: startOfToday },
          },
        ],
      },
      include: orderInclude,
      orderBy: { createdAt: "desc" },
      take: limit,
    });
    return orders.map(mapOrderToDto);
  },

  async findActiveByTenant(tenantId) {
    const orders = await prisma.order.findMany({
      where: {
        tenantId,
        status: { in: ["PENDING", "PREPARING", "READY"] },
      },
      include: orderInclude,
      orderBy: { createdAt: "asc" },
    });
    return orders.map(mapOrderToDto);
  },

  async findByTable(_tableId) {
    return [];
  },

  async findById(orderId) {
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: orderIncludeWithHistory,
    });
    if (!order) return null;
    return mapOrderToDto(order);
  },

  async updateStatus(orderId, status, _changedById, cancellationReason) {
    const current = await prisma.order.findUnique({
      where: { id: orderId },
      select: {
        createdAt: true,
        preparingAt: true,
      },
    });

    const now = new Date();
    const updateData: Record<string, any> = { status };

    if (status === "PREPARING" && !current?.preparingAt) {
      updateData.preparingAt = now;
    } else if (status === "READY") {
      updateData.readyAt = now;
    } else if (status === "DELIVERED") {
      updateData.deliveredAt = now;
    } else if (status === "CANCELLED") {
      updateData.cancelledAt = now;
      if (cancellationReason) {
        updateData.cancellationReason = cancellationReason;
      }
    }

    await prisma.order.update({
      where: { id: orderId },
      data: updateData,
    });
  },

  async batchUpdateStatus(items) {
    if (!items || items.length === 0) return;

    const orderIds = items.map((i) => i.orderId);
    const currentOrders = await prisma.order.findMany({
      where: { id: { in: orderIds } },
      select: {
        id: true,
        preparingAt: true,
      },
    });

    const currentMap = new Map(currentOrders.map((o) => [o.id, o]));
    const now = new Date();
    const dbOperations = [];

    for (const item of items) {
      const current = currentMap.get(item.orderId);
      if (!current) continue;

      const updateData: Record<string, any> = { status: item.status };

      if (item.status === "PREPARING" && !current.preparingAt) {
        updateData.preparingAt = now;
      } else if (item.status === "READY") {
        updateData.readyAt = now;
      } else if (item.status === "DELIVERED") {
        updateData.deliveredAt = now;
      } else if (item.status === "CANCELLED") {
        updateData.cancelledAt = now;
      }

      dbOperations.push(
        prisma.order.update({
          where: { id: item.orderId },
          data: updateData,
        })
      );
    }

    if (dbOperations.length > 0) {
      await prisma.$transaction(dbOperations);
    }
  },

  async getTableSession(tableId) {
    return {
      tableId,
      tableName: "",
      status: "DISABLED" as TableStatus,
      activeOrders: [],
      totalAccumulated: 0,
      sessionOpenedAt: null,
    };
  },

  async togglePriority(orderId: string, isPriority?: boolean) {
    const current = await prisma.order.findUnique({
      where: { id: orderId },
      select: { isPriority: true },
    });
    const nextPriority = typeof isPriority === "boolean" ? isPriority : !current?.isPriority;

    return prisma.order.update({
      where: { id: orderId },
      data: { isPriority: nextPriority },
    });
  },

  async reportIncident(orderId: string, incidentNote: string) {
    return prisma.order.update({
      where: { id: orderId },
      data: { incidentNote, incidentAt: new Date() },
    });
  },

  async updateItemStatus(itemId: string, status: string) {
    return prisma.orderItem.update({
      where: { id: itemId },
      data: { status },
    });
  },
};
