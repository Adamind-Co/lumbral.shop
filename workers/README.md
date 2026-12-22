# workers/

Background jobs that run **outside** the Next.js web server. They reuse the code in `lib/`
(Prisma, RLS helpers, domain logic) and are started with `tsx`, so no separate build step is needed.

Rule for this folder: a worker never opens a public HTTP endpoint. It is started by a scheduler,
does its work over the private network, and exits.

## Why a cron script instead of an API endpoint

| | Cron script (chosen) | `/api/cron/...` endpoint |
|---|---|---|
| Attack surface | None: nothing listens | Public URL; needs a shared secret and can be brute-forced or replayed |
| WAHA access | Private network only (`waha.railway.internal`) | The web app also needs WAHA access |
| Long runs | Can pace messages (4–9 s apart) for minutes | Limited by request timeouts; ties up a web worker |
| Failures | Railway marks the run failed (exit 1) and shows logs | Has to be monitored separately |

## reminders/

`run.ts` runs every hour. For each store whose **local** time (America/Bogota by default) matches
its configured hour (*Agenda → Configurar → Recordatorios*), it sends:

- **Customers:** a reminder for appointments due the same day or the next day. Only customers who
  accepted WhatsApp messages get one, and only for appointments that are pending or confirmed. When
  the store accepts online bookings, the message includes a link to cancel.
- **Business:** a summary of today's appointments, tomorrow's, or the week's (sent on Mondays). It
  goes to the summary number, or to the store's WhatsApp if none is set.

Access control: a store is processed only if a superadmin has enabled **both** the `scheduling` and
`whatsapp` modules for it. Disabling either one stops messages from the next run on.

Idempotency: every message is recorded in `NotificationLog` under a unique `dedupeKey`, so a retry
or a manual rerun never sends the same message twice.
- A failed message is retried up to 3 times.
- 4xx errors from WAHA (such as an invalid number) are marked `SKIPPED` and are not retried.

```bash
npm run worker:reminders -- --dry-run                 # print what would be sent; no sends, no DB writes
npm run worker:reminders                              # normal run
npm run worker:reminders -- --force --tenant <id>     # send a store's batch now, ignoring the hour
```

### Railway setup

1. **WAHA service** (`devlikeapro/waha`)
   - Do **not** generate a public domain for it. Private networking is enough.
   - Variables:
     - `WHATSAPP_API_KEY=<secret>`
     - `WHATSAPP_DEFAULT_ENGINE=NOWEB` (or `WEBJS`)
     - a volume mounted on `/app/.sessions`, so the session survives redeploys
   - Pair the phone once. Open a temporary tunnel with `railway connect` / port-forward, or briefly
     add a domain, scan the QR code at `/dashboard`, then remove the domain.
2. **Reminders cron service.** Create it from this same repo:
   - Build command: `npm ci && npx prisma generate`
   - Start command: `npx tsx workers/reminders/run.ts`
   - Cron schedule: `5 * * * *` (minute 5 of every hour, UTC; the script converts to each store's
     local time)
   - Variables:

     | Variable | Value |
     |---|---|
     | `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` (private URL; must be the runtime `app_user` role, which has the RLS grants) |
     | `WAHA_URL` | `http://${{waha.RAILWAY_PRIVATE_DOMAIN}}:3000` |
     | `WAHA_API_KEY` | same value as `WHATSAPP_API_KEY` on the WAHA service |
     | `WAHA_SESSION` | `default` |
     | `NEXT_PUBLIC_CATALOG_BASE_URL` | public store domain; used for the cancel links |
     | optional | `REMINDERS_MIN_DELAY_MS=4000`, `REMINDERS_MAX_DELAY_MS=9000` |

> WAHA Core runs **one** WhatsApp session, so every message goes out from the central number
> linked to it. To send from each store's own number later, add another `WhatsAppGateway`
> implementation (WAHA Plus multi-session or Evolution API), chosen per store. The job only depends
> on the interface in `lib/modules/whatsapp/gateway.ts`.

### Instant messages (sent by the web app, not by this worker)

Booking events send one short WhatsApp to the customer right away, from the Next.js server
using `after()`, so the booking response never waits on WhatsApp
(`lib/modules/scheduling/notifications.ts`):

| Event | When | Store setting (Agenda → Configurar → WhatsApp) |
|---|---|---|
| Request received | Online booking that awaits approval | "Cuando reserva en línea…" (on by default) |
| Confirmed | The store approves a request, or an online booking confirms itself. Sent as a **WhatsApp calendar event** (`POST /api/{session}/events`) the customer can add to their calendar; plain text if WAHA rejects the event | "Cuando confirmas su cita" (on by default) |
| Cancelled | The store cancels the appointment | "Cuando cancelas su cita" (off by default) |

The same rules apply as for reminders: both modules enabled, the customer accepted WhatsApp, and
one `NotificationLog` row per event. Appointments created from the panel do not send a message
when created.

The **web service** therefore needs the same `WAHA_URL`, `WAHA_API_KEY` and `WAHA_SESSION`
variables as the cron service. When `WAHA_URL` is empty, nothing is sent and nothing fails.

> Session name: WAHA Core accepts only the `default` session. A custom name such as
> `adamind_test` needs WAHA Plus, or a Core build that allows it. If WAHA answers 422 or 404 for
> the session, check this first.

### What to watch

- Exit code 1 means some messages failed or WAHA was disconnected. Check the run logs. Phone numbers
  in the logs are masked.
- If WAHA was disconnected during a store's hour, that hour's batch is not retried automatically.
  Re-pair the phone and run `--force --tenant <id>`.
