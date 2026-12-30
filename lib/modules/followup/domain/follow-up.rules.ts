/**
 * Follow-up suggestions, computed from the appointment history. Pure: no database, no clock.
 * Nothing here sends messages; the store decides who to write to.
 */

export const FOLLOW_UP_KINDS = ["WAITLIST", "NO_SHOW", "DUE", "CARE", "INACTIVE", "THANKS"] as const;
export type FollowUpKind = (typeof FOLLOW_UP_KINDS)[number];
export type FollowUpStatus = "CONTACTED" | "DISMISSED" | "SNOOZED";

/** Kinds that invite the customer to buy again: they need the optional FOLLOW_UP authorization. */
const COMMERCIAL: readonly FollowUpKind[] = ["DUE", "CARE", "INACTIVE"];
export const needsFollowUpConsent = (kind: FollowUpKind) => COMMERCIAL.includes(kind);

/** After an invitation, leave the customer alone for this long. */
export const CONTACT_COOLDOWN_DAYS = 14;
const NO_SHOW_WINDOW_DAYS = 14;
const THANKS_WINDOW_DAYS = 3;
const CARE_AHEAD_DAYS = 15;
const CARE_OVERDUE_DAYS = 60;
const RECOVERY_WINDOW_DAYS = 30;
const DAY_MS = 86_400_000;

export interface FollowUpAppointment {
  id: string;
  createdAt: Date;
  startsAt: Date;
  endsAt: Date;
  status: string;
  subjectId: string | null;
  totalPrice: number;
  services: { productId: string | null; name: string }[];
}

export interface FollowUpCustomer {
  id: string;
  name: string;
  phone: string;
  hasDataConsent: boolean;
  hasFollowUpConsent: boolean;
  whatsappOptIn: boolean;
  /** Active subjects only */
  subjects: { id: string; name: string; care: { label: string; date: string }[] }[];
  appointments: FollowUpAppointment[];
}

export interface FollowUpActionRow {
  key: string;
  customerId: string;
  kind: string;
  status: string;
  snoozeUntil: Date | null;
  createdAt: Date;
}

export interface WaitlistRow {
  id: string;
  customerId: string;
  subjectName: string | null;
  serviceName: string;
  date: string;
  /** A later cancellation left free time that day */
  slotFreed: boolean;
}

export interface FollowUpConfig {
  defaultDays: number;
  inactiveAfterDays: number;
  /** Recommended days between visits by product id */
  serviceDays: ReadonlyMap<string, number>;
}

export interface FollowUpInput {
  now: Date;
  /** Local day of `now` in the store's time zone, YYYY-MM-DD */
  today: string;
  customers: FollowUpCustomer[];
  actions: FollowUpActionRow[];
  waitlist: WaitlistRow[];
  config: FollowUpConfig;
}

export type ContactBlock = "NO_DATA_CONSENT" | "NO_FOLLOW_UP_CONSENT" | "WHATSAPP_OFF";

export interface FollowUpItem {
  key: string;
  kind: FollowUpKind;
  customerId: string;
  customerName: string;
  phone: string;
  subjectName: string | null;
  serviceName: string | null;
  lastVisitAt: string | null;
  daysSinceVisit: number | null;
  /** Usual or recommended days between visits */
  intervalDays: number | null;
  /** The interval comes from this customer's own visits */
  isOwnRhythm: boolean;
  careLabel: string | null;
  /** Local day of the waitlist request or care date */
  date: string | null;
  urgent: boolean;
  /** null = the store may write to them */
  blocked: ContactBlock | null;
}

export interface FollowUpMetrics {
  activeCustomers: number;
  inactiveCustomers: number;
  dueCustomers: number;
  /** Customers with two or more visits, over those with at least one (0-100) */
  returningRate: number | null;
  noShowRate: number | null;
  contacted: number;
  recovered: number;
  recoveredValue: number;
}

const isVisit = (a: FollowUpAppointment, now: Date) =>
  // Many stores never mark "Atendida", so a confirmed appointment that ended counts as a visit
  a.status === "COMPLETED" || (a.status === "CONFIRMED" && a.endsAt <= now);

const isUpcoming = (a: FollowUpAppointment, now: Date) =>
  (a.status === "PENDING" || a.status === "CONFIRMED") && a.endsAt > now;

const daysBetween = (from: Date, to: Date) => Math.floor((to.getTime() - from.getTime()) / DAY_MS);
const dayNumber = (date: string) => Date.parse(`${date}T00:00:00Z`) / DAY_MS;

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** Three visits or more reveal the customer's own rhythm; before that, use the service's. */
export function visitInterval(visits: FollowUpAppointment[], config: FollowUpConfig): { days: number; own: boolean } {
  const ordered = [...visits].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
  const gaps = ordered.slice(1).map((v, i) => daysBetween(ordered[i].startsAt, v.startsAt)).filter((d) => d >= 1);
  if (gaps.length >= 2) return { days: Math.min(365, Math.max(7, Math.round(median(gaps)))), own: true };
  const last = ordered[ordered.length - 1];
  const byService = (last?.services ?? [])
    .map((s) => (s.productId ? config.serviceDays.get(s.productId) : undefined))
    .filter((d): d is number => typeof d === "number");
  return { days: byService.length ? Math.min(...byService) : config.defaultDays, own: false };
}

function blockFor(kind: FollowUpKind, c: FollowUpCustomer): ContactBlock | null {
  // Joining the waitlist is itself a request to be written to
  if (!c.whatsappOptIn && kind !== "WAITLIST") return "WHATSAPP_OFF";
  if (!c.hasDataConsent) return "NO_DATA_CONSENT";
  if (needsFollowUpConsent(kind) && !c.hasFollowUpConsent) return "NO_FOLLOW_UP_CONSENT";
  return null;
}

export function buildFollowUps(input: FollowUpInput): { items: FollowUpItem[]; metrics: FollowUpMetrics } {
  const { now, config } = input;
  const todayNumber = dayNumber(input.today);
  const items: FollowUpItem[] = [];

  const hidden = new Set<string>();
  const lastInvitation = new Map<string, number>();
  for (const a of input.actions) {
    if (a.status !== "SNOOZED" || (a.snoozeUntil && a.snoozeUntil > now)) hidden.add(a.key);
    if (a.status === "CONTACTED" && needsFollowUpConsent(a.kind as FollowUpKind)) {
      lastInvitation.set(a.customerId, Math.max(lastInvitation.get(a.customerId) ?? 0, a.createdAt.getTime()));
    }
  }

  const add = (c: FollowUpCustomer, item: Pick<FollowUpItem, "key" | "kind"> & Partial<FollowUpItem>) => {
    if (hidden.has(item.key)) return;
    const invitedAt = lastInvitation.get(c.id);
    if (needsFollowUpConsent(item.kind) && invitedAt && now.getTime() - invitedAt < CONTACT_COOLDOWN_DAYS * DAY_MS) return;
    items.push({
      customerId: c.id,
      customerName: c.name,
      phone: c.phone,
      subjectName: null,
      serviceName: null,
      lastVisitAt: null,
      daysSinceVisit: null,
      intervalDays: null,
      isOwnRhythm: false,
      careLabel: null,
      date: null,
      urgent: false,
      blocked: blockFor(item.kind, c),
      ...item,
    });
  };

  const byId = new Map(input.customers.map((c) => [c.id, c]));
  for (const w of input.waitlist) {
    const c = byId.get(w.customerId);
    if (!c || w.date < input.today) continue;
    // They already found a time
    if (c.appointments.some((a) => isUpcoming(a, now))) continue;
    add(c, { key: `WAITLIST:${w.id}`, kind: "WAITLIST", subjectName: w.subjectName, serviceName: w.serviceName, date: w.date, urgent: w.slotFreed });
  }

  let active = 0;
  let inactive = 0;
  let withVisits = 0;
  let returning = 0;
  let finished = 0;
  let noShows = 0;
  const dueCustomers = new Set<string>();

  for (const c of input.customers) {
    const subjectName = (id: string | null) => c.subjects.find((s) => s.id === id)?.name ?? null;
    const visits = c.appointments.filter((a) => isVisit(a, now)).sort((a, b) => b.startsAt.getTime() - a.startsAt.getTime());
    const upcoming = c.appointments.filter((a) => isUpcoming(a, now));
    const last = visits[0];

    for (const a of c.appointments) {
      if (daysBetween(a.startsAt, now) > 90 || a.startsAt > now) continue;
      if (a.status === "NO_SHOW") noShows += 1;
      if (a.status === "NO_SHOW" || isVisit(a, now)) finished += 1;
    }

    // Missed appointment with nothing booked since
    const past = c.appointments.filter((a) => a.startsAt <= now && a.status !== "CANCELLED").sort((a, b) => b.startsAt.getTime() - a.startsAt.getTime());
    const missed = past[0]?.status === "NO_SHOW" ? past[0] : null;
    const missedRecently = missed !== null && upcoming.length === 0 && daysBetween(missed.startsAt, now) <= NO_SHOW_WINDOW_DAYS;
    if (missed && missedRecently) {
      add(c, {
        key: `NO_SHOW:${missed.id}`,
        kind: "NO_SHOW",
        subjectName: subjectName(missed.subjectId),
        serviceName: missed.services[0]?.name ?? null,
        lastVisitAt: last?.startsAt.toISOString() ?? null,
        daysSinceVisit: last ? daysBetween(last.startsAt, now) : null,
        urgent: true,
      });
    }

    for (const s of c.subjects) {
      for (const care of s.care) {
        const daysLeft = dayNumber(care.date) - todayNumber;
        if (Number.isNaN(daysLeft) || daysLeft > CARE_AHEAD_DAYS || daysLeft < -CARE_OVERDUE_DAYS) continue;
        add(c, { key: `CARE:${s.id}:${care.label}:${care.date}`, kind: "CARE", subjectName: s.name, careLabel: care.label, date: care.date, urgent: daysLeft < 0 });
      }
    }

    if (!last) continue;
    withVisits += 1;
    if (visits.length > 1) returning += 1;

    if (daysBetween(last.endsAt, now) < THANKS_WINDOW_DAYS) {
      add(c, {
        key: `THANKS:${last.id}`,
        kind: "THANKS",
        subjectName: subjectName(last.subjectId),
        serviceName: last.services[0]?.name ?? null,
        lastVisitAt: last.startsAt.toISOString(),
        daysSinceVisit: daysBetween(last.startsAt, now),
      });
    }

    const rhythm = visitInterval(visits, config);
    const sinceLast = daysBetween(last.startsAt, now);
    // Someone who comes every four months is not lost after three
    const inactiveAfter = Math.max(config.inactiveAfterDays, Math.round(rhythm.days * 1.5));
    if (upcoming.length === 0 && sinceLast >= inactiveAfter) {
      inactive += 1;
      if (missedRecently) continue;
      add(c, {
        key: `INACTIVE:${c.id}:${last.id}`,
        kind: "INACTIVE",
        subjectName: subjectName(last.subjectId),
        serviceName: last.services[0]?.name ?? null,
        lastVisitAt: last.startsAt.toISOString(),
        daysSinceVisit: sinceLast,
        intervalDays: rhythm.days,
        isOwnRhythm: rhythm.own,
      });
      continue;
    }
    active += 1;
    if (missedRecently) continue;

    // "Due" per pet: each has its own rhythm. Visits without a pet only count when no visit names one.
    const activeSubjects = new Set(c.subjects.map((s) => s.id));
    const named = visits.filter((v) => v.subjectId && activeSubjects.has(v.subjectId));
    const groups = new Map<string | null, FollowUpAppointment[]>();
    if (named.length === 0) {
      const unnamed = visits.filter((v) => !v.subjectId);
      if (unnamed.length) groups.set(null, unnamed);
    }
    for (const v of named) groups.set(v.subjectId, [...(groups.get(v.subjectId) ?? []), v]);

    for (const [subjectId, own] of groups) {
      if (upcoming.some((a) => a.subjectId === subjectId || a.subjectId === null || subjectId === null)) continue;
      const latest = own[0];
      const interval = visitInterval(own, config);
      const since = daysBetween(latest.startsAt, now);
      // Not seen for very long while the owner keeps coming: the pet may be gone, so do not suggest it
      if (since < interval.days || since >= Math.max(config.inactiveAfterDays, Math.round(interval.days * 1.5))) continue;
      dueCustomers.add(c.id);
      add(c, {
        key: `DUE:${c.id}:${subjectId ?? "-"}:${latest.id}`,
        kind: "DUE",
        subjectName: subjectName(subjectId),
        serviceName: latest.services[0]?.name ?? null,
        lastVisitAt: latest.startsAt.toISOString(),
        daysSinceVisit: since,
        intervalDays: interval.days,
        isOwnRhythm: interval.own,
      });
    }
  }

  const outcome = recoveries(input);
  const rank = (i: FollowUpItem) => FOLLOW_UP_KINDS.indexOf(i.kind);
  items.sort((a, b) => Number(b.urgent) - Number(a.urgent) || rank(a) - rank(b) || (b.daysSinceVisit ?? 0) - (a.daysSinceVisit ?? 0));

  return {
    items,
    metrics: {
      activeCustomers: active,
      inactiveCustomers: inactive,
      dueCustomers: dueCustomers.size,
      returningRate: withVisits ? Math.round((returning / withVisits) * 100) : null,
      noShowRate: finished ? Math.round((noShows / finished) * 100) : null,
      ...outcome,
    },
  };
}

/** First appointment booked within 30 days after the store wrote to the customer. */
export function bookingAfterContact(contactedAt: Date, appointments: FollowUpAppointment[]): FollowUpAppointment | null {
  return (
    appointments
      .filter(
        (a) =>
          a.createdAt > contactedAt &&
          a.createdAt.getTime() - contactedAt.getTime() <= RECOVERY_WINDOW_DAYS * DAY_MS &&
          a.status !== "CANCELLED" &&
          a.status !== "NO_SHOW"
      )
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())[0] ?? null
  );
}

function recoveries({ now, customers, actions }: FollowUpInput) {
  const byId = new Map(customers.map((c) => [c.id, c]));
  const contacted = new Set<string>();
  // Each appointment counts once, even if the customer was contacted twice
  const recovered = new Map<string, { customerId: string; value: number }>();
  for (const a of actions) {
    // A thank-you message does not try to bring anyone back
    if (a.status !== "CONTACTED" || a.kind === "THANKS" || daysBetween(a.createdAt, now) >= RECOVERY_WINDOW_DAYS) continue;
    contacted.add(a.customerId);
    const booking = bookingAfterContact(a.createdAt, byId.get(a.customerId)?.appointments ?? []);
    if (booking) recovered.set(booking.id, { customerId: a.customerId, value: booking.totalPrice });
  }
  return {
    contacted: contacted.size,
    recovered: new Set([...recovered.values()].map((r) => r.customerId)).size,
    recoveredValue: [...recovered.values()].reduce((sum, r) => sum + r.value, 0),
  };
}

/** Message the store sends from its own WhatsApp; it can edit it before sending. */
export function followUpMessage(
  item: Pick<FollowUpItem, "kind" | "customerName" | "subjectName" | "serviceName" | "careLabel">,
  ctx: { storeName: string; bookingUrl: string | null; reviewUrl: string | null; dateLabel: string | null; careOverdue?: boolean }
): string {
  const name = item.customerName.trim().split(/\s+/)[0];
  const who = item.subjectName;
  const book = ctx.bookingUrl ? `Puedes elegir tu hora aquí: ${ctx.bookingUrl}` : "Respóndenos y te ayudamos a agendar.";
  const optOut = "Si prefieres no recibir estos avisos, respóndenos y los retiramos.";
  const lines: Record<FollowUpKind, string[]> = {
    WAITLIST: [
      `Hola ${name}, te escribe ${ctx.storeName}.`,
      `Nos pediste avisarte si se liberaba un cupo${ctx.dateLabel ? ` el ${ctx.dateLabel}` : ""}${item.serviceName ? ` para ${item.serviceName}` : ""}.`,
      `Tenemos espacio. ${book}`,
    ],
    NO_SHOW: [`Hola ${name}, te escribe ${ctx.storeName}.`, `No pudimos atender ${who ? `a ${who}` : "tu cita"}. ¿Quieres que busquemos otra hora?`, book],
    DUE: [
      `Hola ${name}, te escribe ${ctx.storeName}.`,
      `Ya es buen momento para la próxima cita${who ? ` de ${who}` : ""}${item.serviceName ? ` (${item.serviceName})` : ""}.`,
      book,
      "",
      optOut,
    ],
    CARE: [
      `Hola ${name}, te escribe ${ctx.storeName}.`,
      `${item.careLabel ?? "Un cuidado"}${who ? ` de ${who}` : ""}: ${ctx.careOverdue ? "la fecha registrada era" : "la fecha registrada es"} el ${ctx.dateLabel ?? "próximo control"}.`,
      book,
      "",
      optOut,
    ],
    INACTIVE: [
      `Hola ${name}, te escribe ${ctx.storeName}.`,
      `Hace tiempo no ${who ? `vemos a ${who}` : "te vemos"} y nos gustaría volver a atenderte.`,
      book,
      "",
      optOut,
    ],
    THANKS: [
      `Hola ${name}, gracias por visitar ${ctx.storeName}.`,
      `¿Cómo te fue${who ? ` con ${who}` : ""}? Cuéntanos si algo se puede mejorar.`,
      ...(ctx.reviewUrl ? [`También puedes dejarnos tu reseña: ${ctx.reviewUrl}`] : []),
    ],
  };
  return lines[item.kind].join("\n");
}
