# workers/

Background jobs that run **outside** the Next.js web server. They reuse the code in `lib/`
(domain logic, WhatsApp gateway) and are started with `tsx`.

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

`run.ts` runs every hour and works in each store's **local** time (America/Bogota by default).
Settings are in *Agenda → Configurar → WhatsApp*. It sends:

- **Customers:** one reminder per appointment, 24 h before it, or 2 h before when it was booked less
  than 24 h ahead (stores can also choose 2 h for all). Appointments booked less than 2 h ahead get
  none. Nothing goes out between 21:00 and 7:00: a reminder due at night waits until 7:00, or goes
  out at 20:00 the evening before if 7:00 is too late. A missed run is made up by the next one.
  A rescheduled appointment is reminded again. Only customers who
  accepted WhatsApp messages get one, and only for appointments that are pending or confirmed. When
  the store accepts online bookings, the message includes a link to cancel.
- **Business:** a summary of today's appointments, tomorrow's, or the week's (sent on Mondays), at the
  store's configured hour. It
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
2. **Reminders cron: a Railway Function** (one file, runs on Bun, no repo needed).
   - Create → Function, and paste all of `workers/reminders/railway-function.ts`. Railway installs
     `pg` from the version in its import.
   - That file is generated. After changing the worker or the message texts, run
     `npm run worker:reminders:build` and paste it again. Never edit it by hand.
   - First run it with `REMINDERS_DRY_RUN=true`: it logs the messages every store would get,
     ignoring the hour, and sends nothing. Remove the variable to go live.
   - Alternative without a Function: a service from this repo with start command
     `npx tsx workers/reminders/run.ts`.
   - Cron schedule: `5 * * * *` (minute 5 of every hour, UTC; the script converts to each store's
     local time)
   - Variables:

     | Variable | Value |
     |---|---|
     | `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` (private URL; must be the runtime `app_user` role, which has the RLS grants) |
     | `WAHA_URL` | `http://${{waha.RAILWAY_PRIVATE_DOMAIN}}:3000` |
     | `WAHA_API_KEY` | same value as `WHATSAPP_API_KEY` on the WAHA service |
     | `WAHA_SESSION` | `default` (used by stores without their own session) |
     | `NEXT_PUBLIC_CATALOG_BASE_URL` | public store domain; used for the cancel links |
     | optional | `REMINDERS_MIN_DELAY_MS=4000`, `REMINDERS_MAX_DELAY_MS=9000` |

### Which number sends: one WAHA session per store

One API key serves every session, so the session name decides who sends. A superadmin sets it in the
client drawer (*Sesión de WhatsApp*), which lists the sessions in WAHA and their status. It is stored
in `Tenant.whatsappSession`; stores without one use `WAHA_SESSION`.

Store owners cannot edit it: with a shared key, any session name typed would be able to send.
If one session is disconnected, only the stores that use it stop sending.

### Instant messages (sent by the web app, not by this worker)

Booking events message the customer on WhatsApp right away, from the Next.js server
using `after()`, so the booking response never waits on WhatsApp
(`lib/modules/scheduling/notifications.ts`):

| Event | When | Store setting (Agenda → Configurar → WhatsApp) |
|---|---|---|
| Request received | Online booking that awaits approval | "Cuando reserva en línea…" (on by default) |
| Confirmed | The store approves a request, or an online booking confirms itself. Sends **two messages**: the confirmation text, then a WhatsApp calendar event (`POST /api/{session}/events`) the customer can add to their calendar. If WAHA rejects the event, the text has already been sent | "Cuando confirmas su cita" (on by default) |
| Cancelled | The store cancels the appointment | "Cuando cancelas su cita" (off by default) |

The same rules apply as for reminders: both modules enabled, the customer accepted WhatsApp, and
one `NotificationLog` row per event. Appointments created from the panel do not send a message
when created.

The **web service** therefore needs the same `WAHA_URL`, `WAHA_API_KEY` and `WAHA_SESSION`
variables as the cron service. When `WAHA_URL` is empty, nothing is sent and nothing fails.

> If WAHA answers 422 or 404, check first that the store's session name exists in WAHA.

### Message texts

Stores can rewrite the four customer messages (request, confirmation, cancellation, reminder) in
Agenda → Configurar → WhatsApp, using variables such as `{{cliente.nombre}}`. Custom texts live in
`SchedulingSettings.messageTemplates`; a message without one uses the default text.

- The variables are a fixed list in `lib/modules/scheduling/domain/message-templates.ts`. A template
  only receives those ready-made strings, never a database row, so it cannot read anything else.
- Unknown variables are rejected on save. Values are inserted once and never evaluated.
- The business digest is not customizable.

### What to watch

- Exit code 1 means some messages failed or WAHA was disconnected. Check the run logs. Phone numbers
  in the logs are masked.
- If WAHA was disconnected, customer reminders go out on a later run once it is back, but that day's
  business digest is not retried. Re-pair the phone and run `--force --tenant <id>`.
