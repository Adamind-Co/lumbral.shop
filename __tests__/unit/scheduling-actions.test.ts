import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/cache", () => ({ revalidateTenantAccessCache: vi.fn(), revalidateTenantCache: vi.fn() }));
const background = vi.hoisted(() => [] as Promise<unknown>[]);
vi.mock("next/server", () => ({ after: (fn: () => Promise<unknown>) => background.push(fn()) }));
vi.mock("@/lib/access/server", () => ({
  requireTenantPermission: vi.fn(async () => ({ ok: true, session: { tenantId: "t1", userId: "u1" }, access: {}, tenant: { slug: "t" } })),
}));
vi.mock("@/lib/access/policy", () => ({ can: () => true }));
const notify = vi.hoisted(() => vi.fn(async () => "sent"));
vi.mock("@/lib/modules/scheduling/notifications", () => ({ notifyAppointmentEvent: notify }));

/** Tables saved only when the whole transaction succeeds, like the database does. */
const db = vi.hoisted(() => ({ customers: [] as string[], subjects: [] as string[], appointments: [] as string[], slotTaken: false, transactions: 0 }));
vi.mock("@/lib/db/rls", () => ({
  withTenant: async (_t: string, fn: (tx: unknown) => Promise<unknown>) => {
    db.transactions++;
    const draft = { customers: [...db.customers], subjects: [...db.subjects], appointments: [...db.appointments] };
    const customer = { id: "c1", name: "Laura", phone: "573001234567", tags: [], subjects: [], createdAt: new Date(), whatsappOptIn: true };
    const tx = {
      customer: {
        findUnique: async ({ where }: { where: { tenantId_phone: { phone: string } } }) =>
          draft.customers.includes(where.tenantId_phone.phone) ? { id: "c1", deletedAt: null } : null,
        findFirst: async () => ({ id: "c1" }),
        count: async () => 1,
        create: async ({ data }: { data: { phone: string } }) => (draft.customers.push(data.phone), customer),
      },
      customerSubject: {
        count: async () => 1,
        create: async ({ data }: { data: { name: string; kind: string } }) => (
          draft.subjects.push(data.name), { id: "s1", isActive: true, attributesJson: null, notes: null, photoUrl: null, ...data }
        ),
      },
      resource: { count: async () => 1 },
      appointment: {
        create: async ({ data }: { data: Record<string, unknown> }) => {
          if (db.slotTaken) throw Object.assign(new Error("Appointment_no_overlap"), { code: "23P01" });
          draft.appointments.push(`${data.customerId}/${data.subjectId}`);
          return { ...data, id: "a1", customer, subject: null, items: [] };
        },
      },
    };
    const result = await fn(tx);
    Object.assign(db, draft);
    return result;
  },
}));

import { createAppointmentAction, setAppointmentStatusAction, undoCancellationAction } from "@/app/actions/scheduling";
import { schedulingRepository } from "@/lib/modules/scheduling/scheduling.repository";
import { schedulingService } from "@/lib/modules/scheduling/scheduling.service";

beforeEach(() => {
  Object.assign(db, { customers: [], subjects: [], appointments: [], slotTaken: false });
  background.length = 0;
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  notify.mockClear();
});

describe("booking with a new customer", () => {
  beforeEach(() => {
    vi.spyOn(schedulingRepository, "ensureDefaultResource").mockResolvedValue([
      { id: "r1", name: "Agenda", kind: "STAFF", color: "#000000", isActive: true, sortOrder: 0 },
    ]);
    vi.spyOn(schedulingRepository, "getAvailabilityInputs").mockResolvedValue({
      tenant: { timezone: "America/Bogota", businessCategory: null, landingConfig: null }, byResource: new Map(), storeRules: [], businessHours: [],
    } as never);
    vi.spyOn(schedulingRepository, "getSettings").mockResolvedValue({ subjectKind: "PET" } as never);
    vi.spyOn(schedulingRepository, "listServices").mockResolvedValue([
      { productId: "p1", name: "Baño", price: 1, durationMin: 30, bufferAfterMin: 0, bookableOnline: true, resourceIds: [], variantDurations: {}, variants: [], imageUrl: null },
    ]);
    vi.spyOn(schedulingRepository, "busyAndBlocks").mockResolvedValue({ busy: [], blocks: [] });
  });
  const book = () =>
    createAppointmentAction({
      newCustomer: { name: "Laura", phone: "3001234567", subjectName: "Toby" },
      services: [{ productId: "p1" }],
      startsAt: new Date(Date.now() + 86400_000).toISOString(),
    });

  it("saves nobody when the slot is taken, so trying again works", async () => {
    db.slotTaken = true;
    expect(await book()).toMatchObject({ success: false, message: expect.stringContaining("ocupado") });
    expect(db).toMatchObject({ customers: [], subjects: [], appointments: [] });

    db.slotTaken = false;
    expect(await book()).toMatchObject({ success: true });
    expect(db).toMatchObject({ customers: ["573001234567"], subjects: ["Toby"], appointments: ["c1/s1"] });
  });
});

describe("cancellation notice", () => {
  it("waits longer than the undo toast before running", async () => {
    vi.useFakeTimers();
    vi.spyOn(schedulingRepository, "getAppointmentStatus").mockResolvedValue("CONFIRMED");
    vi.spyOn(schedulingService, "setStatus").mockResolvedValue({ id: "a1" } as never);
    await setAppointmentStatusAction("a1", "CANCELLED");
    await vi.advanceTimersByTimeAsync(10_000);
    expect(notify).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(3_000);
    expect(notify).toHaveBeenCalledWith("t1", "a1", "CANCELLED");
  });

  it("confirms without waiting", async () => {
    vi.spyOn(schedulingRepository, "getAppointmentStatus").mockResolvedValue("PENDING");
    vi.spyOn(schedulingService, "setStatus").mockResolvedValue({ id: "a1" } as never);
    await setAppointmentStatusAction("a1", "CONFIRMED");
    expect(notify).toHaveBeenCalledWith("t1", "a1", "CONFIRMED");
  });

  it("restores the previous state and reports a notice already sent", async () => {
    const cancelledAt = new Date();
    vi.spyOn(schedulingRepository, "getCancelledAt").mockResolvedValue(cancelledAt);
    const setStatus = vi.spyOn(schedulingService, "setStatus").mockResolvedValue({ id: "a1", status: "PENDING" } as never);
    const told = vi.spyOn(schedulingRepository, "wasCancellationAnnounced").mockResolvedValue(true);
    expect(await undoCancellationAction("a1", "PENDING")).toMatchObject({ success: true, data: { customerNotified: true } });
    expect(setStatus).toHaveBeenCalledWith("t1", "a1", "PENDING");
    expect(told).toHaveBeenCalledWith("t1", "a1", cancelledAt);
    expect(await undoCancellationAction("a1", "COMPLETED")).toMatchObject({ success: false });
  });
});
