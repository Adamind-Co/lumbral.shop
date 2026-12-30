import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const actions = vi.hoisted(() => ({
  getAgendaRangeAction: vi.fn(async () => ({ success: true, data: { appointments: [], blocks: [] } })),
  rescheduleAppointmentAction: vi.fn(),
  setAppointmentStatusAction: vi.fn(),
  undoCancellationAction: vi.fn(),
  updateAppointmentNotesAction: vi.fn(),
  createAppointmentAction: vi.fn(),
  getSlotsAction: vi.fn(),
}));
vi.mock("@/app/actions/scheduling", () => actions);
vi.mock("@/app/actions/customers", () => ({ searchCustomersAction: vi.fn() }));
const toast = vi.hoisted(() => Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), warning: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import { AgendaClient, type AgendaInitialData } from "@/components/scheduling/agenda/AgendaClient";
import { willNotify } from "@/components/scheduling/agenda/customer-notice";
import { visibleHours } from "@/lib/modules/scheduling/domain/visible-hours";
import type { AppointmentView } from "@/lib/modules/scheduling/domain/scheduling.types";

const TZ = "America/Bogota";
const NOW = new Date("2026-12-22T13:00:00Z"); // 8:00 a. m.

function appt(id: string, name: string, startsAt: string, minutes = 60, over: Partial<AppointmentView> = {}): AppointmentView {
  return {
    id,
    startsAt,
    endsAt: new Date(new Date(startsAt).getTime() + minutes * 60000).toISOString(),
    status: "CONFIRMED",
    source: "INTERNAL",
    resourceId: "r1",
    customer: { id: `c-${id}`, name, phone: "573001234567", whatsappOptIn: true },
    subject: null,
    items: [],
    customerNotes: null,
    internalNotes: null,
    totalPrice: 0,
    ...over,
  };
}

const princesa = appt("princesa", "Princesa", "2026-12-23T15:00:00.000Z"); // Wed 10:00
const coco = appt("coco", "Coco", "2026-12-24T15:00:00.000Z"); // Thu 10:00

const base: AgendaInitialData = {
  storeName: "Tienda",
  timeZone: TZ,
  resources: [{ id: "r1", name: "Agenda", kind: "STAFF", color: "#4F46E5", isActive: true, sortOrder: 0 }],
  services: [],
  windowsByResource: {},
  subjectLabel: null,
  canManage: true,
  canSettings: false,
  canCreateCustomers: true,
  publicUrl: null,
  customerNotices: { confirm: true, cancel: false },
  initialFrom: "2026-12-21",
  initialTo: "2026-12-27",
  appointments: [princesa, coco],
  pending: [],
  blocks: [],
  startHour: 7,
  endHour: 20,
};

/** Columns of 100 px side by side: Monday 0-100, Tuesday 100-200… */
function layOutColumns(container: HTMLElement) {
  container.querySelectorAll<HTMLElement>("[data-col]").forEach((el, i) => {
    el.getBoundingClientRect = () => ({ left: i * 100, right: i * 100 + 100, top: 0, bottom: 800, width: 100, height: 800, x: i * 100, y: 0, toJSON: () => ({}) });
  });
}
const card = (name: string) => screen.getByRole("button", { name: new RegExp(name) });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }));
  HTMLElement.prototype.setPointerCapture = vi.fn();
  actions.rescheduleAppointmentAction.mockImplementation(async (input: { id: string; startsAt: string; endsAt: string }) => ({
    success: true,
    data: { ...[princesa, coco].find((a) => a.id === input.id)!, startsAt: input.startsAt, endsAt: input.endsAt },
  }));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("dragging an appointment", () => {
  it("moves the one picked up when dropped on top of another in a different day", async () => {
    const { container } = render(<AgendaClient {...base} />);
    layOutColumns(container);
    fireEvent.pointerDown(card("Princesa"), { button: 0, pointerId: 1, pointerType: "mouse", clientX: 250, clientY: 200 });
    fireEvent.pointerMove(window, { pointerId: 1, clientX: 350, clientY: 200 });
    expect(screen.getByTestId("landing").textContent).toContain("Princesa");
    expect(card("Princesa")).toBeTruthy();
    // The pointer is released over Coco
    fireEvent.pointerUp(card("Coco"), { pointerId: 1, clientX: 350, clientY: 200 });
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    expect(actions.rescheduleAppointmentAction).toHaveBeenCalledTimes(1);
    expect(actions.rescheduleAppointmentAction).toHaveBeenCalledWith(
      expect.objectContaining({ id: "princesa", startsAt: "2026-12-24T15:00:00.000Z" })
    );
    expect(screen.queryByTestId("landing")).toBeNull();
  });

  it("says the customer was not told and can put it back", async () => {
    render(<AgendaClient {...base} />);
    fireEvent.pointerDown(card("Princesa"), { button: 0, pointerId: 1, pointerType: "mouse", clientX: 0, clientY: 200 });
    fireEvent.pointerMove(window, { pointerId: 1, clientX: 0, clientY: 264 });
    fireEvent.pointerUp(window, { pointerId: 1, clientX: 0, clientY: 264 });
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    const options = toast.success.mock.calls[0][1];
    expect(options.description).toBe("No se le avisó al cliente.");
    expect(options.cancel.label).toBe("Avisar");
    await act(async () => options.action.onClick());
    expect(actions.rescheduleAppointmentAction).toHaveBeenLastCalledWith({
      id: "princesa",
      startsAt: princesa.startsAt,
      endsAt: princesa.endsAt,
      resourceId: "r1",
    });
  });

  it("ignores fingers, so scrolling never moves an appointment, and a tap still opens it", () => {
    render(<AgendaClient {...base} />);
    fireEvent.pointerDown(card("Princesa"), { button: 0, pointerId: 1, pointerType: "touch", clientX: 0, clientY: 200 });
    fireEvent.pointerMove(window, { pointerId: 1, clientX: 0, clientY: 80 });
    fireEvent.pointerUp(window, { pointerId: 1, clientX: 0, clientY: 80 });
    expect(actions.rescheduleAppointmentAction).not.toHaveBeenCalled();
    fireEvent.click(card("Princesa"));
    expect(screen.getByRole("dialog").textContent).toContain("Princesa");
  });
});

describe("cancelling", () => {
  const request = appt("req", "Sofía", "2026-12-23T15:00:00.000Z", 60, { status: "PENDING" });

  async function cancel(props: Partial<AgendaInitialData>) {
    actions.setAppointmentStatusAction.mockResolvedValue({ success: true, data: { ...request, status: "CANCELLED" } });
    render(<AgendaClient {...base} appointments={[request]} {...props} />);
    fireEvent.click(card("Sofía"));
    fireEvent.click(screen.getByRole("button", { name: "Cancelar cita" }));
    const question = screen.getByRole("dialog").textContent;
    fireEvent.click(screen.getByRole("button", { name: "Sí, cancelar" }));
    await waitFor(() => expect(toast).toHaveBeenCalled());
    return { question, options: toast.mock.calls[0][1] };
  }

  it("undo puts a request back as a request", async () => {
    const { question, options } = await cancel({});
    expect(question).toContain("No se le avisará al cliente.");
    actions.undoCancellationAction.mockResolvedValue({ success: true, data: { appointment: request, customerNotified: false } });
    await act(async () => options.action.onClick());
    expect(actions.undoCancellationAction).toHaveBeenCalledWith("req", "PENDING");
    expect(toast.warning).not.toHaveBeenCalled();
    expect(card("Sofía")).toBeTruthy();
  });

  it("warns when the customer already got the cancellation", async () => {
    const { question, options } = await cancel({ customerNotices: { confirm: true, cancel: true } });
    expect(question).toContain("Se le avisará al cliente por WhatsApp.");
    actions.undoCancellationAction.mockResolvedValue({ success: true, data: { appointment: request, customerNotified: true } });
    await act(async () => options.action.onClick());
    expect(toast.warning.mock.calls[0][0]).toContain("ya recibió el aviso");
  });
});

describe("on a phone", () => {
  it("opens on today and keeps earlier days one tap away", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} }));
    render(<AgendaClient {...base} appointments={[appt("old", "Lunes Pasado", "2026-12-21T15:00:00.000Z"), princesa]} />);
    expect(card("Princesa")).toBeTruthy();
    expect(screen.queryByText("Lunes Pasado")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Ver días anteriores (1 cita)" }));
    expect(screen.getByText("Lunes Pasado")).toBeTruthy();
  });
});

describe("what the grid shows", () => {
  it("widens the hours for appointments outside working hours", () => {
    const hours = { startHour: 7, endHour: 20 };
    expect(visibleHours([], TZ, hours)).toEqual(hours);
    expect(visibleHours([appt("a", "A", "2026-12-22T10:30:00.000Z", 30)], TZ, hours)).toEqual({ startHour: 5, endHour: 20 });
    expect(visibleHours([appt("b", "B", "2026-12-23T04:30:00.000Z", 90)], TZ, hours)).toEqual({ startHour: 7, endHour: 24 });
  });

  it("promises a notice only when one will be sent", () => {
    const on = { confirm: true, cancel: false };
    expect(willNotify(princesa, "confirm", on, NOW)).toBe(true);
    expect(willNotify(princesa, "cancel", on, NOW)).toBe(false);
    expect(willNotify({ ...princesa, customer: { ...princesa.customer, whatsappOptIn: false } }, "confirm", on, NOW)).toBe(false);
    expect(willNotify(princesa, "confirm", on, new Date("2027-01-01T00:00:00Z"))).toBe(false);
  });
});
