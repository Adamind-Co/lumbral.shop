# Política de Versionamiento — Luma (`luma.co`)

Este documento define el estándar de versionamiento del proyecto para mantener trazabilidad entre cambios de base de datos (Prisma), motor de plantillas (`luma_templates/`), dashboard y storefront público.

---

## 1. Esquema de Versionamiento (SemVer)

El proyecto sigue **Semantic Versioning (`MAJOR.MINOR.PATCH`)** reflejado en [package.json](file:///c:/dev/luma.co/package.json) y en los tags de Git (`vX.Y.Z`).

| Segmento | Cuándo incrementar | Ejemplos en Luma |
| :--- | :--- | :--- |
| **`MAJOR` (`X.0.0`)** | Cambios incompatibles en contratos, esquema de BD o arquitectura pública. | Cambio de contrato en `LumaTemplateProps` que rompa plantillas existentes, migración destructiva de Prisma o cambio de proveedor de autenticación. |
| **`MINOR` (`0.X.0`)** | Nuevas funcionalidades compatibles hacia atrás. | Nueva plantilla en `luma_templates/` (ej. `urban-catalog`), nuevo módulo en el dashboard (ej. librería `MediaAsset`), soporte opcional de `CartDrawer` por plantilla, nuevos endpoints o migraciones aditivas. |
| **`PATCH` (`0.0.X`)** | Correcciones de bugs, ajustes visuales o mejoras internas sin cambiar contratos. | Corrección en `landing-schema.ts`, ajustes de CSS en una plantilla, optimizaciones de rendimiento o fixes en validaciones. |

> **Nota sobre fase `0.x.y`:** Mientras el proyecto esté en `0.x.y`, los incrementos `MINOR` agrupan hitos funcionales completos y los `PATCH` agrupan correcciones puntuales antes de estabilizar `1.0.0`.

---

## 2. Convención de Commits (Conventional Commits)

Los commits del repositorio siguen el formato `<tipo>(<alcance>): <descripción breve>`:

- `feat(<alcance>)`: nueva funcionalidad (incrementa `MINOR` en release).
- `fix(<alcance>)`: corrección de error (incrementa `PATCH` en release).
- `refactor(<alcance>)`: reestructuración sin cambio de comportamiento externo.
- `perf(<alcance>)`: mejora de rendimiento.
- `docs(<alcance>)`: documentación y archivos de contexto.
- `chore(<alcance>)`: tareas de mantenimiento, dependencias o configuración.
- `test(<alcance>)`: pruebas unitarias o de integración.

**Alcances recomendados:** `templates`, `storefront`, `landing`, `cart`, `menu`, `media`, `admin`, `db`, `auth`, `ui`.

---

## 3. Flujo de Release y Seguimiento

Antes de subir versión en `package.json` y crear un tag:

1. **Validación técnica obligatoria:**
   ```bash
   npm run typecheck
   npm run lint
   npm run test:ci
   ```
2. **Base de datos (si hay cambios en `prisma/schema.prisma`):**
   - Verificar que la migración esté generada en `prisma/migrations/` y el cliente actualizado en `generated/prisma/`.
3. **Actualizar versión y etiquetar:**
   - Actualizar `"version"` en [package.json](file:///c:/dev/luma.co/package.json).
   - Registrar el commit de release: `chore(release): vX.Y.Z`.
   - Crear el tag anotado en Git:
     ```bash
     git tag -a vX.Y.Z -m "Release vX.Y.Z"
     ```

---

## 4. Línea Base Actual (`0.6.1`)

- **Versión anterior:** `0.6.0`
- **Versión actual:** `0.6.1`
- **Hitos incluidos en `0.6.1`:**
  - **Corrección de redirección canónica en producción (`ERR_TOO_MANY_REDIRECTS`):**
    - Se eliminó `www.lumbral.shop` de `REDIRECT_SOURCE_HOSTS` en [canonical-host.ts](file:///c:/dev/luma.co/lib/routing/canonical-host.ts) para evitar bucles con la redirección apex ↔ `www` gestionada por Vercel Domains, manteniendo la redirección `308` de `lumbral.store` → `https://lumbral.shop`.

### Versión `0.6.0`

- **Versión anterior:** `0.5.0`
- **Versión actual:** `0.6.0`
- **Hitos incluidos en `0.6.0`:**
  - **Seguridad, PostgreSQL RLS y Control de Acceso (Bloque 1):**
    - Esquema simplificado a dos planes (`DEMO` / `EMPRENDEDOR`), `ENABLE + FORCE ROW LEVEL SECURITY` con políticas por operación y GUCs transaccionales (`withTenant`, `withPlatformAdmin`, `withPublicStorefront`).
    - Acceso 100% por invitación (eliminado `/register`, bloqueo en Better Auth, expiración en memoria/cache y guardas de suscripción vencida).
    - Validación fail-closed de imágenes sin SVG, rate limiting, allowlist en `/api/og-image`, headers de seguridad CSP/HSTS/nosniff y protección de scripts destructivos.
  - **Tarifas Personalizadas, Marca Lumbral y Flujos UX (Bloque 2):**
    - Campo `customPriceCop` por suscripción para tarifas negociadas en creación, conversión, renovación y `/dashboard/plan`.
    - Unificación de marca a **Lumbral** (`https://lumbral.shop`), precio base `$20.000/mes`, generación de `og-image.png`, correos transaccionales, páginas legales (`/terms`, `/privacy`), vista `StorePausedView` e ISR en storefront.
    - Corrección de toggles de entrega (`Domicilio` vs `Recoger en tienda`), toasts globales (`<Toaster />`), pestañas de configuración y menú móvil **"Más"**, onboarding prellenado con QR y protección de medios usados en `LandingConfig`.
  - **Observabilidad, Redirección Canónica y Operación en Producción (Bloque 3):**
    - Redirección permanente `308` desde `lumbral.store` y `www.*` hacia `https://lumbral.shop` en `proxy.ts`.
    - Endpoint `GET /api/health` con ping SQL a PostgreSQL, logger estructurado con redacción de secretos y `app/global-error.tsx`.
    - CI / ESLint 100% verde, script `npm run ops:check-env` y guía operativa [PRODUCTION_RUNBOOK.md](file:///c:/dev/luma.co/docs/PRODUCTION_RUNBOOK.md).

### Versión `0.5.0`

- **Versión anterior:** `0.4.0`
- **Versión actual:** `0.5.0`
- **Hitos incluidos en `0.5.0`:**
  - **Migración de Dashboard a `/dashboard/*`:**
    - Nueva jerarquía de rutas (`/dashboard/inicio`, `/dashboard/catalogo`, `/dashboard/analitica`, `/dashboard/plan`, `/dashboard/soporte`, `/dashboard/tienda/diseno`, `/dashboard/tienda/configuraciones/*`) con redirecciones desde rutas legacy y actualización de `proxy.ts`, `Sidebar`, `MobileDashboardNav` y revalidaciones de caché.
    - Modularización de configuraciones de tienda (`StoreGeneralCard`, `StoreContactCard`, `StoreLinksCard`, `StorePaymentMethodsCard`) y acción `updateStorePaymentMethodsAction`.
  - **Rediseño de Landing Page con Showcase 3D:**
    - Nuevo componente interactivo `ShoeShowcase3D` con Three.js (`three`, `@types/three`) y rediseño visual de `LandingClient` / `page.module.css`.
  - **Optimización de Imágenes en Servidor y Gobernanza Legal:**
    - Pipeline de optimización server-side con `sharp` (`lib/server-image.ts` + `server-image.test.ts`), mejoras en recorte/compresión cliente y almacenamiento.
    - Barra legal obligatoria `LumaLegalBar` integrada en `LumaCopyrightBar` (`LumaFooterProps`), más detección de cambios parciales `landing-diff` (`lib/storefront/core/landing-diff.ts` + `landing-diff.test.ts`).

### Versión `0.4.0`

- **Versión anterior:** `0.3.0`
- **Versión actual:** `0.4.0`
- **Hitos incluidos en `0.4.0`:**
  - **Plantilla `floral-catalog` ("Floristería"):**
    - Nueva plantilla por ocasiones con grilla responsiva (2/3/4 cols), chips de confianza, filtros sticky, bandas promocionales hacia WhatsApp, acordeones de cuidados/entrega y `FloralCartDrawer` dedicado.
  - **Gestor de Planes SuperAdmin (`/a/g/s`):**
    - CRUD de planes en base de datos (`PlansManager`, `planRepository`, `admin-plans.ts`) y selección 100% dinámica de planes activos en creación y cambio de plan de clientes, más corrección de superposición de placeholder en `FloatingField`.
  - **Rediseño de «Mi Página» y Gobernanza de Plantillas:**
    - Nueva segmentación semántica en 5 pestañas (`Plantilla`, `Apariencia`, `Portada`, `Catálogo y Pie`, `Pop-up`), vista previa en tiempo real sin guardar, preservación de parámetros por plantilla (`templateParamsById`), barra centralizada obligatoria `LumaCopyrightBar` y suite `template-governance.test.tsx`.
  - **Catálogo Global de Medios de Pago (`PaymentMethodAsset`):**
    - Modelo y migración `20261205232500_add_payment_method_assets`, gestor en `/a/g/s` (`PaymentMethodsManager`) y bloque `LumaPaymentMethodsBar` / `PaymentMethodLogo` (soporte PNG/WEBP/JPG/JPEG/SVG con fallback `generic.png`) en las 6 plantillas.

### Versión `0.3.0`

- **Versión anterior:** `0.2.0`
- **Versión actual:** `0.3.0`
- **Hitos incluidos en `0.3.0`:**
  - **Administración de plantillas (`TemplateAsset.isEnabled`):**
    - Posibilidad de habilitar y deshabilitar plantillas desde el dashboard de administración (`/a/g/s` → **Plantillas**), con migración aditiva `20261203053000_add_template_is_enabled`.
    - Filtrado en el editor de clientes (`/landing`), selector de creación de clientes y validación en acciones de servidor (`saveLandingDraftAction`, `publishLandingAction`) y creación de nuevas tiendas (`tenantRepository`).
  - **Storefront, metadatos y plantillas:**
    - Metadatos dinámicos por tienda (`lib/storefront/metadata.ts`), favicons y manifiesto web en `public/`.
    - Mejoras en `urban-catalog`, soporte de parámetros de plantilla (`TemplateParamsPanel`) y portadas de categorías (`CategoryCoversPanel`).

### Versión `0.2.0`

- **Versión anterior:** `0.1.0`
- **Hitos incluidos en `0.2.0`:**
  - **Motor de plantillas (`luma_templates/`):**
    - Nueva plantilla `urban-catalog` (portada, menú lateral de categorías/subcategorías, tarjetas con descuentos, vista de detalle con variantes en grilla y acordeón de notas, y footer con datos reales de `Tenant`).
    - Soporte opcional de `CartDrawer` personalizado por plantilla (`LumaCartDrawerProps` + `useCartDrawerState` + resolución en `CartIsland` con fallback al drawer por defecto) e implementación de `UrbanCartDrawer`.
    - Validación dinámica de `VALID_TEMPLATES` derivada directamente desde `LUMA_TEMPLATES` en [landing-schema.ts](file:///c:/dev/luma.co/lib/storefront/core/landing-schema.ts).
  - **Medios y catálogo:**
    - Modelo `MediaAsset` con migración `20261203011318_add_media_asset` y gestor de medios en `components/dashboard/media/`.
