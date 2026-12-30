import { needsClosing } from "@/lib/modules/scheduling/domain/appointment.rules";
import type { AppointmentView } from "@/lib/modules/scheduling/domain/scheduling.types";
import { addDays, formatDateKeyLong, formatTimeLabel, toDateKey } from "@/lib/time/zoned";

/** Agenda figures shown on the home screen. */
export interface TodayAgenda {
  /** Every appointment of the day that was not cancelled */
  total: number;
  /** Still to be attended today, soonest first */
  remaining: AppointmentView[];
  /** This week's appointments that ended without recording whether the customer came */
  toCloseCount: number;
  /** Upcoming requests waiting for approval, soonest first */
  pending: AppointmentView[];
}

export interface StockAttention {
  outCount: number;
  lowCount: number;
  /** A few products to name in each message */
  out: string[];
  low: { name: string; available: number }[];
}

export type AttentionKind = "pending" | "close" | "out" | "low" | "draft";

export interface AttentionItem {
  kind: AttentionKind;
  title: string;
  detail: string;
  href: string;
}

export function summarizeAgenda(
  week: AppointmentView[],
  pending: AppointmentView[],
  now: Date,
  timeZone: string
): TodayAgenda {
  const today = toDateKey(now, timeZone);
  const ofToday = week.filter((a) => a.status !== "CANCELLED" && toDateKey(new Date(a.startsAt), timeZone) === today);
  return {
    total: ofToday.length,
    remaining: ofToday.filter(
      (a) => (a.status === "PENDING" || a.status === "CONFIRMED") && new Date(a.endsAt).getTime() > now.getTime()
    ),
    toCloseCount: week.filter((a) => needsClosing(a, now)).length,
    pending,
  };
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

function listNames(names: string[], total: number): string {
  const rest = total - names.length;
  return rest > 0 ? `${names.join(", ")} y ${rest} más` : names.join(", ");
}

function dayLabel(instant: Date, now: Date, timeZone: string): string {
  const day = toDateKey(instant, timeZone);
  const today = toDateKey(now, timeZone);
  if (day === today) return "hoy";
  return day === addDays(today, 1) ? "mañana" : formatDateKeyLong(day);
}

/** What needs the store's action, most urgent first. Customers waiting for an answer lead. */
export function buildAttentionItems(input: {
  agenda: TodayAgenda | null;
  stock: StockAttention | null;
  hasDesignDraft: boolean;
  now: Date;
  timeZone: string;
}): AttentionItem[] {
  const { agenda, stock, now, timeZone } = input;
  const items: AttentionItem[] = [];

  if (agenda && agenda.pending.length > 0) {
    const first = agenda.pending[0];
    const startsAt = new Date(first.startsAt);
    items.push({
      kind: "pending",
      title: plural(agenda.pending.length, "solicitud de cita por confirmar", "solicitudes de cita por confirmar"),
      detail: `La más próxima: ${first.customer.name}, ${dayLabel(startsAt, now, timeZone)}, ${formatTimeLabel(startsAt, timeZone)}`,
      href: "/dashboard/agenda?ver=solicitudes",
    });
  }
  if (agenda && agenda.toCloseCount > 0) {
    items.push({
      kind: "close",
      title: plural(agenda.toCloseCount, "cita por cerrar", "citas por cerrar"),
      detail:
        agenda.toCloseCount === 1
          ? "Ya terminó. Marca si el cliente asistió."
          : "Ya terminaron. Marca si los clientes asistieron.",
      href: "/dashboard/agenda?ver=lista",
    });
  }
  if (stock && stock.outCount > 0) {
    items.push({
      kind: "out",
      title: plural(stock.outCount, "producto agotado", "productos agotados"),
      detail: listNames(stock.out, stock.outCount),
      href: "/dashboard/inventario?filtro=stock",
    });
  }
  if (stock && stock.lowCount > 0) {
    items.push({
      kind: "low",
      title: plural(stock.lowCount, "producto con stock bajo", "productos con stock bajo"),
      detail: listNames(
        stock.low.map((p) => `${p.name} (${p.available === 1 ? "queda" : "quedan"} ${p.available})`),
        stock.lowCount
      ),
      href: "/dashboard/inventario?filtro=stock",
    });
  }
  if (input.hasDesignDraft) {
    items.push({
      kind: "draft",
      title: "Cambios de diseño sin publicar",
      detail: "Tus clientes todavía ven la versión anterior de la tienda.",
      href: "/dashboard/tienda/diseno",
    });
  }
  return items;
}
