# LUMA — DESIGN SYSTEM

## 0. Contexto

**Luma** es una plataforma SaaS de Adamind Tech diseñada para **emprendedores y negocios** que necesitan un panel ágil de gestión de **catálogos, productos y página pública** para mostrar su oferta por internet en un solo enlace y recibir pedidos directos por **WhatsApp**.

El producto debe sentirse **cálido, editorial, moderno y confiable**: cercano para un emprendedor que administra su catálogo desde el celular o el computador, y lo suficientemente limpio y estructurado para operar todos los días sin fricción.

Referencias de calidad visual:

- Editorial Commerce / Lookbooks modernos (calidez, jerarquía, espacio en blanco)
- Stripe / Linear / Notion (claridad operativa en el panel de gestión)

No copiar interfaces ajenas. Tomar únicamente como referencia:

- simplicidad
- consistencia
- claridad
- jerarquía visual
- calidez editorial + precisión operativa

### Personalidad

Luma =

**Warm Editorial Commerce + Practical SaaS**

Debe sentirse:

- cercano
- editorial
- claro
- moderno
- ágil
- confiable
- enfocado en producto y venta por WhatsApp

No debe sentirse:

- genérico o frío (azul corporativo estándar)
- recargado ni visualmente ruidoso
- infantil
- complejo o excesivamente técnico

---

# 1. DESIGN TOKENS

Todos los componentes y pantallas de Luma DEBEN utilizar estos tokens, alineados con la página principal (`app/page.module.css`).

No inventar colores, tamaños o radios arbitrarios.

---

## 1.1 Colores de Marca (Luma Main Page)

### Primary (Verde Bosque Profundo — CTA Principal & Confianza)

```text
forest-hover:  #0A2C19
forest-600:    #0F3D24   (CTA principal, acciones clave, marca)
forest-100:    #DCF7C8   (WhatsApp Mint suave, confirmaciones y burbujas de pedido)
```

### Accent (Naranja Terracota — Acento Editorial Luma)

```text
orange-hover:  #D94B0C
orange-500:    #F25C19   (Acento Luma, focus rings, highlights, badges destacados)
orange-soft:   rgba(242, 92, 25, 0.14)
```

El naranja terracota (`#F25C19`) debe utilizarse con moderación para dirigir la atención hacia elementos clave de marca, estados activos y puntos focales.

---

## 1.2 Neutrales Cálidos & Superficies

La base de Luma es **crema editorial cálida** y **tinta carbón bosque**, evitando grises azulados fríos en la experiencia principal.

```text
ink-900:       #111512   (Carbón Bosque — títulos, texto principal)
ink-700:       #4B524D   (Texto secundario)
ink-muted:     #707772   (Labels, placeholders, metadata)

border-warm:   #E5DDD0   (Bordes estándar de cards, inputs y divisores)
surface-alt:   #F2ECE2   (Arena Suave — superficies secundarias, pills inactivas)
bg-cream:      #FAF6F0   (Crema Cálido Editorial — fondo base de la aplicación)
white:         #FFFFFF   (Superficie de cards, modales y controles elevados)
```

---

## 1.3 Semantic Colors

```text
success-700: #15803D
success-600: #16A34A
success-100: #DCFCE7
success-50:  #F0FDF4

warning-700: #B45309
warning-600: #D97706
warning-100: #FEF3C7
warning-50:  #FFFBEB

error-700:   #B91C1C
error-600:   #DC2626
error-100:   #FEE2E2
error-50:    #FEF2F2

info-700:    #0369A1
info-600:    #0284C7
info-100:    #E0F2FE
info-50:     #F0F9FF
```

---

# 2. COLOR USAGE

La interfaz debe mantener una base limpia, cálida y de alto contraste.

Distribución aproximada:

```text
Neutrales cálidos (#FAF6F0, #FFFFFF, #F2ECE2, #111512): 78%
Primary (#0F3D24 / #DCF7C8):                             12%
Accent (#F25C19):                                          5%
Semantic:                                                  5%
```

### Regla

- **Verde Bosque (`#0F3D24`)** = acción principal, publicar, guardar, enviar por WhatsApp.
- **Naranja Terracota (`#F25C19`)** = acento editorial, foco activo, etiquetas destacadas.
- **Crema (`#FAF6F0`) y Blanco (`#FFFFFF`)** = lienzo y tarjetas limpias para que las fotos de los productos sean las protagonistas.

---

# 3. TIPOGRAFÍA

## Font family

Utilizar exclusivamente:

**Inter** (`'Inter', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`)

No utilizar múltiples familias tipográficas en la interfaz base de Luma (las plantillas públicas de `luma_templates/` pueden adaptar estilos según su contrato, manteniendo legibilidad).

---

## Type Scale

```text
hero-display:
clamp(2.55rem, 6.2vw, 4.35rem) / 1.05 / 800 / letter-spacing: -0.04em

h1:
32px–36px / 1.15 / 800 / letter-spacing: -0.03em

h2:
26px–30px / 1.2 / 700 / letter-spacing: -0.02em

h3:
20px–24px / 1.25 / 700 / letter-spacing: -0.015em

h4:
18px / 1.3 / 600

body-lg:
17px–18px / 1.55 / 400

body:
15px–16px / 1.5 / 400

body-sm:
14px / 1.45 / 500

caption:
12px–13px / 1.4 / 500
```

### Font weights

```text
400 = Regular
500 = Medium
600 = Semibold
700 = Bold
800 = Extrabold (titulares editoriales, logo y hero)
```

---

# 4. SPACING SYSTEM

Escala basada en 4px:

```text
space-1:  4px
space-2:  8px
space-3:  12px
space-4:  16px
space-5:  20px
space-6:  24px
space-8:  32px
space-10: 40px
space-12: 48px
space-16: 64px
space-20: 80px
```

### Uso habitual

```text
Icon → text:       8px
Label → input:    6–8px
Input → input:    16px
Card padding:     20–24px
Section spacing:  32–48px
Page padding:     20–32px
```

---

# 5. BORDER RADIUS

Luma combina **pills (`999px`)** para botones principales, chips y barras de acción con **radios generosos y limpios** para tarjetas e inputs.

```text
radius-sm:   6px
radius-md:   10px   (controles compactos, botones de menú móvil)
radius-lg:   14px   (inputs, items internos)
radius-xl:   20px   (tarjetas de producto y bloques)
radius-2xl:  28px   (contenedores destacados / mockups)
radius-full: 999px  (botones CTA, badges/pills, avatares)
```

---

# 6. BORDERS

Color estándar:

```text
#E5DDD0
```

Border sutil / secundario:

```text
#F2ECE2
```

Utilizar:

```text
border: 1px solid #E5DDD0
```

No utilizar bordes negros duros ni bordes gruesos innecesarios.

---

# 7. SHADOWS

Luma prioriza contraste limpio y bordes cálidos `#E5DDD0`, usando sombras suaves para elevación puntual:

### Soft (Navbar / Cards elevadas)

```text
0 6px 24px rgba(17, 21, 18, 0.04)
```

### Medium (Drawer / Dropdown / CTA Verde Bosque)

```text
0 12px 28px rgba(15, 61, 36, 0.22)
0 18px 36px rgba(17, 21, 18, 0.08)
```

### Large (Showcase / Mockups / Modales)

```text
0 24px 56px rgba(17, 21, 18, 0.14)
```

---

# 8. BUTTON SYSTEM

## Button heights

```text
sm: 34px
md: 42px
lg: 48px
```

---

# 9. BUTTON VARIANTS

## Primary (CTA Verde Bosque)

```text
background: #0F3D24
color: #FFFFFF
border-radius: 999px
font-weight: 700
```

Hover:

```text
background: #0A2C19
```

## Accent (Terracota Luma — destacado editorial)

```text
background: #F25C19
color: #FFFFFF
border-radius: 999px
font-weight: 700
```

Hover:

```text
background: #D94B0C
```

## Secondary

```text
background: #FFFFFF
border: 1px solid #E5DDD0
color: #111512
border-radius: 999px
```

Hover:

```text
background: #F2ECE2
```

## Ghost

```text
background: transparent
color: #4B524D
```

Hover:

```text
background: #F2ECE2
color: #111512
```

## Destructive

```text
background: #DC2626
color: #FFFFFF
```

Hover:

```text
background: #B91C1C
```

Utilizar exclusivamente para acciones destructivas (ej. eliminar producto o categoría).

---

# 10. BUTTON RULES

Cada contexto debe tener **UNA acción primaria** clara.

### Orden

```text
Secondary → Primary
```

Ejemplo:

```text
Cancelar → Guardar producto
```

Para acciones destructivas:

```text
Cancelar → Eliminar
```

---

# 11. BUTTON ICONS

Iconos (`lucide-react`):

```text
16px → small
18px → standard
20px → large
```

Gap:

```text
8px
```

Ejemplo:

```text
[ +  Agregar producto ]
```

---

# 12. INPUT SYSTEM

### Default

```text
height: 42px
padding-x: 14px
font: 14px–15px
radius: 10px (o 999px en barras de búsqueda/slug)
background: #FFFFFF
border: 1px solid #E5DDD0
color: #111512
```

### Focus

```text
border: #F25C19 (o #0F3D24)
box-shadow: 0 0 0 3px rgba(242, 92, 25, 0.14)
```

### Error

```text
border: #DC2626
```

Los labels deben estar fuera del input. Nunca utilizar únicamente placeholder como label.

---

# 13. CARDS

```text
background: #FFFFFF
border: 1px solid #E5DDD0
radius: 20px (o 14px en paneles densos)
padding: 20px–24px
```

Las cards agrupan información relacionada (producto, categoría, bloque de configuración, vista previa) sin competir con la fotografía del producto.

---

# 14. BADGES Y CHIPS

```text
height: 24px–28px
padding: 4px 10px
radius: 999px (o 6px en tablas administrativas)
font: 12px / 600
```

Estados habituales en catálogo:

```text
Disponible / Publicado → #DCF7C8 / #0F3D24
Destacado / Oferta     → #F25C19 / #FFFFFF (o tint suave)
Agotado / Pausado      → #F2ECE2 / #707772
Error                  → #FEE2E2 / #B91C1C
```

---

# 15. SIDEBAR & NAVEGACIÓN DEL PANEL

Navegación principal del emprendedor (`components/layout/Sidebar.tsx`):

- **Inicio** (`/overview`): resumen del catálogo, enlace público para compartir y acciones rápidas.
- **Mi Página** (`/landing`): personalización visual móvil, portada (hero), galería/slides, tema y selección de plantilla (`luma_templates/`).
- **Catálogo** (`/catalogo`): categorías, productos, precios, imágenes, variantes/modificadores y disponibilidad.
- **Analítica** (`/analytics`): métricas de visitas e interacción.
- **Configuraciones** (`/configuraciones`): Mi Negocio, Pedidos WhatsApp, Horarios, Mi Plan, Soporte & Ayuda.

---

# 16. DASHBOARD

El dashboard debe mostrar primero lo que el emprendedor necesita para publicar y vender hoy:

```text
Page Header (título claro + 1 acción principal)
Enlace público del catálogo (copiar / compartir / abrir)
Métricas o estado del catálogo
Listado o editor limpio (Catálogo / Mi Página)
```

No llenar el dashboard con cards innecesarias ni métricas de cocina/mesas heredadas de restaurante.

---

# 17. ENTREPRENEUR & CATALOG UX

La interfaz debe hablar el idioma de **emprendedores y tiendas online** que venden por internet y WhatsApp.

Preferir:

```text
Catálogo
Productos
Categorías
Variantes / Opciones
Disponible / Agotado
Mi Página
Enlace de tu tienda
Pedidos por WhatsApp
Horarios de atención
Configuraciones
```

Evitar terminología heredada del fork de restaurantes:

```text
✘ Mesas / Código QR por mesa
✘ Comandas / KDS / Cocina
✘ Meseros / Comensales / Carta del restaurante
✘ Inventario de ingredientes / Reservas
```

El usuario no debería necesitar conocimientos técnicos para publicar su catálogo en minutos.

---

# 18. PRODUCT & WHATSAPP DETAILS

Detalles visuales propios de Luma:

- Fotografía protagonista del producto (aspecto limpio, buena luz, sin overlays que tapen el producto).
- Indicadores inmediatos de disponibilidad (`Disponible` / `Agotado`) y etiquetas editoriales (`Top ventas`, `Nuevo`, `Oferta`).
- Previsualización clara del enlace único (`luma.adamind.cloud/[slug]`).
- Flujo directo a **WhatsApp** (`#DCF7C8` / `#0F3D24`) con resumen de carrito claro para el cliente y el emprendedor.
- Respeto estricto al contrato de plantillas en `luma_templates/CONTEXT.md`.

---

# 19. LANDING PAGE (PÁGINA PRINCIPAL DE LUMA)

Estructura y tokens definidos en `app/page.tsx`, `app/LandingClient.tsx` y `app/page.module.css`:

- **Navbar fija** con blur sobre `#FAF6F0`, logo `Luma`, enlaces limpios y acceso a iniciar sesión.
- **Hero editorial** con titular de alto impacto (`clamp(2.55rem, 6.2vw, 4.35rem)`, `font-weight: 800`), creador interactivo de enlace, CTA Verde Bosque (`#0F3D24`) y demo interactiva de catálogo + WhatsApp.
- **Beneficios / Showcase / Precios / FAQ / CTA Final / Footer** manteniendo coherencia total con `#FAF6F0`, `#F2ECE2`, `#E5DDD0`, `#111512`, `#0F3D24` y `#F25C19`.

---

# 20. RESPONSIVE & ACCESSIBILITY

- **Mobile-First:** tanto las páginas públicas (`/[slug]`) como el panel del emprendedor deben operarse cómodamente con el pulgar desde `360px+`.
- **Contraste:** texto `#111512` sobre `#FAF6F0` o `#FFFFFF`; texto blanco `#FFFFFF` sobre `#0F3D24` y `#F25C19`.
- **Focus visible:** ring `#F25C19` (`rgba(242, 92, 25, 0.14)`) en inputs y controles interactivos.
- **Touch targets:** mínimo `40px`–`44px` de alto en móvil.

---

# 21. DO & DON'T

### El LLM DEBE:

- Usar la paleta oficial de Luma (`#FAF6F0`, `#F2ECE2`, `#FFFFFF`, `#E5DDD0`, `#111512`, `#0F3D24`, `#F25C19`, `#DCF7C8`).
- Usar `Inter` como familia tipográfica principal.
- Mantener una sola acción primaria por contexto (`#0F3D24`).
- Escribir todo el copy en lenguaje de **catálogos, productos, emprendedores y ventas por WhatsApp**.
- Priorizar simplicidad, velocidad de edición y experiencia móvil.

### El LLM NO DEBE:

- Reintroducir colores azules/indigo del fork antiguo (`#2563EB`, `#1E3A8A`, `#4F46E5`) en nuevas pantallas de marca Luma.
- Usar terminología de restaurantes (`Restro`, `mesas`, `meseros`, `KDS`, `comandas`, `carta de restaurante`).
- Sobrecargar tarjetas o dashboards con sombras pesadas o ruido visual.
- Romper el contrato de `luma_templates/contracts.ts` al crear o editar plantillas.

---

# 22. REGLA FINAL PARA EL LLM

Antes de generar cualquier pantalla o componente de **Luma**, verifica:

```text
¿Usa los colores reales de Luma (#FAF6F0, #0F3D24, #F25C19, #111512, #E5DDD0)?
¿Usa la tipografía Inter con jerarquía clara?
¿Habla de catálogos, productos y negocios (sin restos de Restro)?
¿Existe una única acción primaria clara?
¿Funciona cómodamente en móvil (360px+) y escritorio?
```

**LUMA**

_Tu página, catálogo y marca en un solo lugar._
