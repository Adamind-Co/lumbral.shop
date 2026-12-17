# Lumbral — Runbook de Producción y Lanzamiento del Piloto

Guía operativa para desplegar, validar y operar **Lumbral** (`https://lumbral.shop`) en producción.

---

## 1. Dominios y Redirección Canónica (`lumbral.store` → `lumbral.shop`)

- **Dominio principal:** `https://lumbral.shop`
- **Dominio alias / redirección:** `lumbral.store`, `www.lumbral.store`, `www.lumbral.shop`

### Configuración recomendada en DNS / Edge + Aplicación
1. En Cloudflare / DNS / proveedor de hosting (Railway o Vercel), apunta tanto `lumbral.shop` como `lumbral.store` (y sus subdominios `www`) al servicio de producción con TLS/HTTPS activo.
2. Si usas Cloudflare, configura una **Redirect Rule** (301/308) en el borde para redirigir `lumbral.store/*` y `www.*` hacia `https://lumbral.shop/$1` antes de llegar al origen.
3. Como respaldo automático dentro de la app, [`proxy.ts`](../proxy.ts) utiliza [`resolveCanonicalRedirectUrl`](../lib/routing/canonical-host.ts) para responder `308 Permanent Redirect` hacia `https://lumbral.shop` manteniendo ruta y query string.

---

## 2. Variables de Entorno y Validación Pre-Despliegue

Antes de cada despliegue, valida que no falten secretos ni URLs críticas ejecutando:

```bash
npm run ops:check-env -- --strict
```

Variables clave en producción (referencia en [`.env.example`](../.env.example)):
- `NODE_ENV=production`
- `NEXT_PUBLIC_APP_URL=https://lumbral.shop`
- `BETTER_AUTH_URL=https://lumbral.shop`
- `NEXT_PUBLIC_CATALOG_BASE_URL=lumbral.shop`
- `BETTER_AUTH_SECRET` (mínimo 32 caracteres aleatorios: `openssl rand -base64 32`)
- `SUPERADMIN_EMAILS` (correos autorizados para `/a/g/s`)
- `RESEND_API_KEY` y `RESEND_FROM_EMAIL="Lumbral <no-reply@lumbral.shop>"` (con dominio verificado en Resend)
- `STORAGE_PROVIDER` y credenciales del proveedor elegido (`supabase`, `s3` o `cloudinary`).

---

## 3. PostgreSQL RLS en Producción (`app_user` vs `DIRECT_URL`)

Todas las tablas operativas tienen **Row-Level Security (`ENABLE + FORCE ROW LEVEL SECURITY`)** habilitado mediante la migración `20261216000000_harden_rls_and_security`.

- **`DIRECT_URL`**: usa el rol propietario/migrador (ej. `postgres`) exclusivamente para `npx prisma migrate deploy`.
- **`DATABASE_URL`** (runtime de la app): **debe usar un rol sin `BYPASSRLS` ni `SUPERUSER`**, como `app_user` (DML-only: `SELECT, INSERT, UPDATE, DELETE` en `public`). Si `DATABASE_URL` se conecta como `postgres` / superusuario, PostgreSQL omitirá la evaluación de políticas RLS aunque el código envíe las transacciones con `withTenant` / `withPlatformAdmin` / `withPublicStorefront`.

### Verificación SQL rápida en PostgreSQL
```sql
-- 1. Confirmar que todas las tablas tienen RLS + FORCE activos
SELECT tablename, rowsecurity, relforcerowsecurity
FROM pg_tables t
JOIN pg_class c ON c.relname = t.tablename
WHERE schemaname = 'public' AND tablename NOT LIKE '_prisma_%'
ORDER BY tablename;

-- 2. Confirmar que app_user no tiene BYPASSRLS ni SUPERUSER
SELECT rolname, rolsuper, rolbypassrls FROM pg_roles WHERE rolname = 'app_user';
```

---

## 4. Backups, Migraciones y Recuperación

### Regla de oro antes de migrar
1. Ejecuta un backup manual antes de aplicar migraciones estructurales sobre producción:
   ```bash
   pg_dump "$DIRECT_URL" --format=custom --no-owner --no-acl -f "backup_lumbral_$(date +%Y%m%d_%H%M%S).dump"
   ```
2. Aplica migraciones solo hacia adelante (nunca `migrate reset` ni `db push --force-reset`):
   ```bash
   npx prisma migrate deploy
   npx prisma migrate status
   ```
3. Mantén habilitados los **backups automáticos diarios** en Railway (y prueba una restauración periódica en staging):
   ```bash
   pg_restore --dbname="$TARGET_DATABASE_URL" --no-owner --no-acl backup_lumbral_YYYYMMDD_HHMMSS.dump
   ```

---

## 5. Monitoreo de Salud y Logs

- **Healthcheck endpoint:** `GET https://lumbral.shop/api/health`
  - Responde `200 OK` con `{ "status": "ok", "db": "ok", "latencyMs": <ms>, "timestamp": ... }` (con timeout de 3s y `Cache-Control: no-store`).
  - Responde `503 Service Unavailable` si PostgreSQL no responde (`{ "status": "degraded", "db": "error" }`), sin exponer detalles ni credenciales.
  - Configura un monitor externo (ej. Better Stack / UptimeRobot / Railway Healthcheck) cada 60s apuntando a `/api/health`.
- **Logging:** [`lib/observability/logger.ts`](../lib/observability/logger.ts) emite JSON estructurado en producción redactando automáticamente llaves sensibles (`password`, `token`, `secret`, `authorization`, `cookie`, `service_role`).

---

## 6. Checklist de Arranque del Piloto

1. [ ] `npm run ops:check-env -- --strict` sin errores (idealmente 0 advertencias).
2. [ ] `npx prisma migrate status` indica `Database schema is up to date!`.
3. [ ] `GET https://lumbral.shop/api/health` responde `200 OK`.
4. [ ] `https://lumbral.store/` redirige `308` → `https://lumbral.shop/`.
5. [ ] `/register` retorna `404` / no accesible (alta 100% por invitación en `/a/g/s`).
6. [ ] SuperAdmin creado / verificado con `npm run admin:manage` e ingreso probado en `/a/g/s`.
7. [ ] Crear un comercio piloto en `/a/g/s`:
   - Verificar correo de bienvenida enviado por Resend (sin contraseña en el correo).
   - Probar tarifa personalizada (`customPriceCop`) en `/dashboard/plan` y métricas MRR.
   - Subir imagen de catálogo y logo, verificar carga en tienda pública `/[slug]`.
   - Probar flujo completo de carrito y mensaje a WhatsApp en dispositivo móvil.
   - Probar pausar tienda / vencer suscripción y confirmar vista de tienda pausada (`StorePausedView`).
