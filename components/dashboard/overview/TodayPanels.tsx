import Link from "next/link";
import { AlertTriangle, ArrowRight, CalendarClock, CheckCircle2, ClipboardCheck, PackageX, Palette } from "lucide-react";
import type { AttentionItem, AttentionKind, TodayAgenda } from "@/lib/modules/overview/attention";
import { formatTimeLabel } from "@/lib/time/zoned";
import styles from "@/app/(dashboard)/overview/page.module.css";

const VISIBLE_APPOINTMENTS = 6;

const ICONS: Record<AttentionKind, typeof PackageX> = {
  pending: CalendarClock,
  close: ClipboardCheck,
  out: PackageX,
  low: AlertTriangle,
  draft: Palette,
};

export function AttentionPanel({ items, incomplete }: { items: AttentionItem[]; incomplete: boolean }) {
  return (
    <section className={styles.panel} aria-labelledby="inicio-atender">
      <div className={styles.panelHeader}>
        <h2 id="inicio-atender" className={styles.sectionTitle}>Por atender</h2>
      </div>
      {items.length > 0 && (
        <ul className={styles.rows}>
          {items.map((item) => {
            const Icon = ICONS[item.kind];
            return (
              <li key={item.kind}>
                <Link href={item.href} className={styles.row}>
                  <span className={`${styles.rowIcon} ${item.kind === "out" ? styles.rowIconDanger : item.kind === "low" ? styles.rowIconWarning : ""}`}>
                    <Icon size={18} strokeWidth={1.8} aria-hidden="true" />
                  </span>
                  <span className={styles.rowText}>
                    <span className={styles.rowTitle}>{item.title}</span>
                    <span className={styles.rowDetail}>{item.detail}</span>
                  </span>
                  <ArrowRight size={16} className={styles.rowArrow} aria-hidden="true" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {incomplete ? (
        <p className={styles.panelNote} role="status">
          No pudimos revisar todos tus pendientes. Recarga la página para intentarlo de nuevo.
        </p>
      ) : (
        items.length === 0 && (
          <p className={styles.panelNote}>
            <CheckCircle2 size={18} className={styles.checkIconDone} aria-hidden="true" />
            Estás al día, no tienes nada pendiente.
          </p>
        )
      )}
    </section>
  );
}

export function TodayAppointmentsPanel({ agenda, timeZone }: { agenda: TodayAgenda | null; timeZone: string }) {
  const remaining = agenda?.remaining ?? [];
  const hidden = remaining.length - VISIBLE_APPOINTMENTS;
  return (
    <section className={styles.panel} aria-labelledby="inicio-citas">
      <div className={styles.panelHeader}>
        <h2 id="inicio-citas" className={styles.sectionTitle}>
          Citas de hoy
          {agenda && agenda.total > 0 && (
            <span className={styles.titleCount}>
              {remaining.length > 0 ? `${remaining.length === 1 ? "Queda" : "Quedan"} ${remaining.length} de ${agenda.total}` : `${agenda.total} en total`}
            </span>
          )}
        </h2>
        <Link href="/dashboard/agenda" className={styles.cardActionLink}>
          Ver agenda
        </Link>
      </div>

      {remaining.length > 0 ? (
        <ul className={styles.rows}>
          {remaining.slice(0, VISIBLE_APPOINTMENTS).map((a) => {
            const services = a.items.map((i) => i.name).join(", ");
            return (
              <li key={a.id}>
                <Link href={`/dashboard/agenda?cita=${a.id}`} className={styles.row}>
                  <time className={styles.rowTime} dateTime={a.startsAt}>
                    {formatTimeLabel(new Date(a.startsAt), timeZone)}
                  </time>
                  <span className={styles.rowText}>
                    <span className={styles.rowTitle}>
                      {a.customer.name}
                      {a.subject && <span className={styles.rowSubject}> · {a.subject.name}</span>}
                    </span>
                    {services && <span className={styles.rowDetail}>{services}</span>}
                  </span>
                  {a.status === "PENDING" && <span className={styles.badgeWarning}>Por confirmar</span>}
                  <ArrowRight size={16} className={styles.rowArrow} aria-hidden="true" />
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className={styles.panelNote}>
          {!agenda
            ? "No pudimos cargar tus citas. Recarga la página para intentarlo de nuevo."
            : agenda.total > 0
              ? "No quedan más citas por hoy."
              : "No tienes citas para hoy."}
        </p>
      )}
      {hidden > 0 && (
        <Link href="/dashboard/agenda" className={styles.moreLink}>
          Ver {hidden} más en la agenda
        </Link>
      )}
    </section>
  );
}
