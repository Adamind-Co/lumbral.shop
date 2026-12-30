import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { actions, repo, tx } = vi.hoisted(() => ({
  actions: { getAgendaRangeAction: vi.fn(async () => ({ success: true, data: { appointments: [], blocks: [] } })) },
  repo: { listAppointments: vi.fn(), listUpcomingPending: vi.fn() },
  tx: {
    inventoryAlertRule: { findUnique: vi.fn() },
    product: { fields: { minStockAlert: "minStockAlert-ref" }, count: vi.fn(), findMany: vi.fn() },
  },
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/rls", () => ({ withTenant: async (_id: string, fn: (t: unknown) => unknown) => fn(tx) }));
vi.mock("@/lib/modules/scheduling/scheduling.repository", () => ({ schedulingRepository: repo }));
vi.mock("@/app/actions/scheduling", () => ({
  ...actions,
  rescheduleAppointmentAction: vi.fn(),
  setAppointmentStatusAction: vi.fn(),
  undoCancellationAction: vi.fn(),
  updateAppointmentNotesAction: vi.fn(),
  createAppointmentAction: vi.fn(),
  getSlotsAction: vi.fn(),
}));
vi.mock("@/app/actions/customers", () => ({ searchCustomersAction: vi.fn() }));

import { AgendaClient, type AgendaInitialData } from "@/components/scheduling/agenda/AgendaClient";
import { AttentionPanel, TodayAppointmentsPanel } from "@/components/dashboard/overview/TodayPanels";
import { buildAttentionItems, summarizeAgenda } from "@/lib/modules/overview/attention";
import { loadStockAttention, loadTodayAgenda } from "@/lib/modules/overview/home-data";
import type { AppointmentStatus, AppointmentView } from "@/lib/modules/scheduling/domain/scheduling.types";

const TZ = "America/Bogota";
// Wednesday 23 December, 8:00 p. m. in Bogotá: already the 24th in UTC
const NOW = new Date("2026-12-24T01:00:00Z");

function appt(id: string, startsAt: string, status: AppointmentStatus = "CONFIRMED", name = "Laura"): AppointmentView {
  return {
    id,
    startsAt,
    endsAt: new Date(new Date(startsAt).getTime() + 3_600_000).toISOString(),
    status,
    source: "INTERNAL",
    resourceId: "r1",
    customer: { id: "c1", name, phone: "573001234567", whatsappOptIn: true },
    subject: { id: "s1", name: "Rocky", kind: "PET" },
    items: [{ name: "Baño", durationMin: 60, unitPrice: 0, quantity: 1, productId: null }],
    customerNotes: null,
    internalNotes: null,
    totalPrice: 0,
  };
}

const week = [
  appt("mon", "2026-12-21T15:00:00.000Z"), // over, never closed
  appt("done", "2026-12-23T14:00:00.000Z", "COMPLETED"),
  appt("cancelled", "2026-12-24T02:00:00.000Z", "CANCELLED"),
  appt("tonight", "2026-12-24T01:30:00.000Z"),
  appt("tomorrow", "2026-12-24T15:00:00.000Z"),
];

afterEach(cleanup);

describe("Inicio: trabajo del día", () => {
  it("uses the store's day, not the server's", () => {
    const agenda = summarizeAgenda(week, [], NOW, TZ);
    expect(agenda.total).toBe(2);
    expect(agenda.remaining.map((a) => a.id)).toEqual(["tonight"]);
    expect(agenda.toCloseCount).toBe(1);
  });

  it("puts customers waiting for an answer first and links to the exact place", () => {
    const agenda = summarizeAgenda(week, [appt("p", "2026-12-24T15:00:00.000Z", "PENDING", "Sofía")], NOW, TZ);
    const items = buildAttentionItems({
      agenda,
      stock: { outCount: 3, lowCount: 1, out: ["A", "B"], low: [{ name: "C", available: 1 }] },
      hasDesignDraft: true,
      now: NOW,
      timeZone: TZ,
    });
    expect(items.map((i) => i.kind)).toEqual(["pending", "close", "out", "low", "draft"]);
    expect(items[0].title).toBe("1 solicitud de cita por confirmar");
    expect(items[0].detail).toMatch(/Sofía, mañana, 10:00/);
    expect(items[2].detail).toBe("A, B y 1 más");
    expect(items[3].detail).toBe("C (queda 1)");
  });

  it("never says everything is up to date when something could not be read", () => {
    const { rerender } = render(<AttentionPanel items={[]} incomplete />);
    expect(screen.queryByText(/Estás al día/)).toBeNull();
    expect(screen.getByRole("status").textContent).toContain("No pudimos revisar");
    rerender(<AttentionPanel items={[]} incomplete={false} />);
    expect(screen.getByText(/Estás al día/)).toBeTruthy();
  });

  it("lists today's appointments with a link to each one", () => {
    render(<TodayAppointmentsPanel agenda={summarizeAgenda(week, [], NOW, TZ)} timeZone={TZ} />);
    expect(screen.getByRole("link", { name: /Laura.*Rocky.*Baño/ }).getAttribute("href")).toBe("/dashboard/agenda?cita=tonight");
  });

  it("keeps working when the agenda cannot be read", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    repo.listAppointments.mockRejectedValue(new Error("db"));
    repo.listUpcomingPending.mockResolvedValue([]);
    expect(await loadTodayAgenda("t", TZ, NOW)).toBeNull();
    log.mockRestore();
  });

  it("respects a store that turned low stock alerts off", async () => {
    tx.inventoryAlertRule.findUnique.mockResolvedValue({ lowStockEnabled: false, defaultMinStock: 5 });
    expect(await loadStockAttention("t")).toEqual({ outCount: 0, lowCount: 0, out: [], low: [] });
    expect(tx.product.count).not.toHaveBeenCalled();
  });

  it("scopes stock to the store's active tracked goods", async () => {
    tx.inventoryAlertRule.findUnique.mockResolvedValue(null);
    tx.product.count.mockResolvedValue(1);
    tx.product.findMany.mockResolvedValue([{ name: "Arnés", stockAvailable: 3 }]);
    expect((await loadStockAttention("t"))?.low).toEqual([{ name: "Arnés", available: 3 }]);
    for (const [args] of tx.product.count.mock.calls) {
      expect(args.where).toMatchObject({ tenantId: "t", deletedAt: null, status: "ACTIVE", trackInventory: true });
    }
  });
});

describe("Agenda opened from Inicio", () => {
  beforeEach(() => {
    vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }));
  });
  const base = {
    storeName: "Tienda", timeZone: TZ, services: [], windowsByResource: {}, subjectLabel: "Mascota",
    resources: [{ id: "r1", name: "Agenda", kind: "STAFF", color: "#4F46E5", isActive: true, sortOrder: 0 }],
    canManage: true, canSettings: false, canCreateCustomers: true, publicUrl: null,
    initialFrom: "2026-12-21", initialTo: "2026-12-27",
    appointments: week, pending: [appt("p", "2099-12-24T15:00:00.000Z", "PENDING", "Sofía")], blocks: [],
    startHour: 7, endHour: 20, customerNotices: { confirm: true, cancel: false },
  } as AgendaInitialData;

  it("shows the appointment that was clicked, once", () => {
    window.history.replaceState(null, "", "/dashboard/agenda?cita=tonight");
    render(<AgendaClient {...base} open={{ appointmentId: "tonight" }} />);
    expect(screen.getByRole("dialog").textContent).toContain("Laura");
    expect(window.location.search).toBe("");
  });

  it("shows the requests, or the new appointment form only to who can create", () => {
    const { unmount } = render(<AgendaClient {...base} open={{ view: "pending" }} />);
    expect(screen.getByRole("dialog").textContent).toContain("Sofía");
    unmount();
    render(<AgendaClient {...base} canManage={false} open={{ view: "new" }} />);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
