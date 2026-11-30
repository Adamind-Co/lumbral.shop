# Luma

**Luma** es una plataforma SaaS de Adamind Tech pensada para que **emprendedores y negocios** gestionen su catálogo de productos, personalicen su página pública y vendan por internet compartiendo un solo enlace con pedidos directos a **WhatsApp**.

---

## Arquitectura Funcional

### 1. Página Pública y Motor de Plantillas (`/[slug]` & `luma_templates/`)
- Vista pública mobile-first en `app/(public)/[slug]/page.tsx`.
- Motor de plantillas intercambiables bajo un contrato único (`luma_templates/contracts.ts` y `luma_templates/CONTEXT.md`):
  - `editorial-clean` (Editorial Clean)
  - `boutique-minimal` (Boutique Minimal)
  - `local-warm` (Local & Cercana)
  - `catalog-express` (Catálogo Express)
- Carrito de compras con envío de pedido formateado directo al WhatsApp del negocio.

### 2. Panel del Emprendedor (`app/(dashboard)/`)
- **Inicio (`/overview`):** resumen del negocio, tarjeta para compartir el enlace público (`SharePageCard`) y acciones rápidas.
- **Mi Página (`/landing`):** editor visual con vista previa móvil (`MobileLandingEditor`), configuración de portada (hero), galería/slides, tema y selección de plantilla.
- **Catálogo (`/catalogo`):** gestión completa de categorías, productos, precios, imágenes, destacados, disponibilidad y grupos de opciones/modificadores reutilizables.
- **Analítica (`/analytics`):** métricas de visitas e interacción con el catálogo.
- **Configuraciones (`/configuraciones`):**
  - Mi Negocio (perfil comercial, slug, logo y redes)
  - Pedidos WhatsApp (configuración de recepción de pedidos)
  - Horarios de atención
  - Mi Plan
  - Soporte & Ayuda (tickets de soporte)

### 3. Autenticación, Multi-tenant y Administración
- Arquitectura multi-tenant basada en `Tenant` (Prisma + PostgreSQL / SQLite local).
- Autenticación con Next-Auth v5 + Supabase Auth y flujo de onboarding.
- Panel de administración de plataforma (`components/admin/MasterControlHub.tsx`) para gestión de clientes, suscripciones, cuentas, tickets e investigación de mercado.

---

## Stack Tecnológico

- **Framework:** Next.js 16 (App Router) + React 19
- **Base de Datos:** PostgreSQL (Prisma ORM) con Better-SQLite3 para entorno local
- **Autenticación y Storage:** Next-Auth v5 + Supabase
- **Estilos y UI:** CSS Modules, Design System de Luma (`design.md` basado en `app/page.module.css`), Radix UI, Lucide Icons, GSAP (landing principal)

---

## Desarrollo Local

```bash
# 1. Instalar dependencias
npm install

# 2. Sincronizar la base de datos local
npm run db:push

# 3. Insertar datos de prueba
npm run db:seed

# 4. Iniciar entorno de desarrollo
npm run dev
```

Abre [http://localhost:3000](http://localhost:3000) en tu navegador.
