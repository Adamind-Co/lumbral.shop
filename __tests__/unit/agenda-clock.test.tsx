import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const actions = vi.hoisted(() => ({
  getAgendaRangeAction: vi.fn(async () => ({ success: true, data: { appointments: [], blocks: [] } })),
}));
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
import { MessageTemplatesEditor } from "@/components/scheduling/settings/MessageTemplatesEditor";

const props = {
  storeName: "Puerto Peludos",
  timeZone: "America/Bogota",
  resources: [{ id: "r1", name: "Agenda", kind: "STAFF", color: "#4F46E5", isActive: true, sortOrder: 0 }],
  services: [],
  windowsByResource: {},
  subjectLabel: "Mascota",
  canManage: true,
  canSettings: false,
  canCreateCustomers: true,
  publicUrl: null,
  customerNotices: { confirm: true, cancel: false },
  initialFrom: "2026-12-21",
  initialTo: "2026-12-27",
  appointments: [
    {
      id: "a1",
      startsAt: "2026-12-22T15:00:00.000Z",
      endsAt: "2026-12-22T16:00:00.000Z",
      status: "CONFIRMED",
      source: "INTERNAL",
      resourceId: "r1",
      customer: { id: "c1", name: "Laura", phone: "573001234567", whatsappOptIn: true },
      subject: null,
      items: [],
      customerNotes: null,
      internalNotes: null,
      totalPrice: 0,
    },
  ],
  pending: [],
  blocks: [],
  startHour: 7,
  endHour: 20,
} as AgendaInitialData;

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("agenda clock", () => {
  it("moves to the new day and reloads when local midnight passes", async () => {
    vi.setSystemTime(new Date("2026-12-23T04:59:00Z")); // 23:59 in Bogotá, Dec 22
    render(<AgendaClient {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "Día" }));
    expect(screen.getAllByText(/22 de diciembre/).length).toBeGreaterThan(0);
    expect(actions.getAgendaRangeAction).not.toHaveBeenCalled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(90_000);
    });
    expect(screen.getAllByText(/23 de diciembre/).length).toBeGreaterThan(0);
    expect(actions.getAgendaRangeAction).toHaveBeenCalledTimes(1);
  });

  it("flags a confirmed appointment once its time is over", () => {
    vi.setSystemTime(new Date("2026-12-22T15:30:00Z"));
    const { unmount } = render(<AgendaClient {...props} />);
    expect(screen.queryByText(/por cerrar/)).toBeNull();
    unmount();
    vi.setSystemTime(new Date("2026-12-22T16:30:00Z"));
    render(<AgendaClient {...props} />);
    expect(screen.getByText(/1 por cerrar/)).toBeTruthy();
  });
});

describe("message editor", () => {
  it("inserts a variable at the cursor and reports unknown ones", () => {
    const onChange = vi.fn();
    const base = {
      onChange,
      storeName: "Puerto Peludos",
      storeAddress: null,
      hasSubject: true,
      sampleManageUrl: null,
      timeZone: "America/Bogota",
      today: "2026-12-22",
    };
    const { rerender } = render(<MessageTemplatesEditor {...base} value={{ CONFIRMED: "Hola !" }} />);
    const box = screen.getByRole("textbox") as HTMLTextAreaElement;
    box.setSelectionRange(5, 5);
    fireEvent.click(screen.getByRole("button", { name: "Mascota" }));
    expect(onChange).toHaveBeenCalledWith({ CONFIRMED: "Hola {{mascota.nombre}}!" });

    rerender(<MessageTemplatesEditor {...base} value={{ CONFIRMED: "Hola {{mascota.nombre}}!" }} />);
    expect(screen.getByText("Hola Toby!")).toBeTruthy();
    rerender(<MessageTemplatesEditor {...base} value={{ CONFIRMED: "Hola {{cliente.telefono}}" }} />);
    expect(screen.getByText(/Este dato no existe/)).toBeTruthy();
  });
});
