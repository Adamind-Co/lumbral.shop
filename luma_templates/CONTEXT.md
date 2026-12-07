# Luma Templates — Arquitectura, Segmentación y Gobernanza

Este directorio contiene el motor de plantillas de **Luma / Lumbral**. Todas las plantillas cumplen un **contrato único y auditable** para que los negocios puedan cambiar de diseño en 1 toque sin perder contenido, catálogo, ajustes personalizados, medios de pago ni flujo de pedidos por WhatsApp.

---

## 1. Estructura de carpetas obligatoria

```text
luma_templates/
├── CONTEXT.md                       # Reglas arquitectónicas y de gobernanza obligatorias
├── contracts.ts                     # Contrato único (LumaTemplateProps, LumaProductDetailProps, LumaCartDrawerProps)
├── TemplateRenderer.tsx             # Orquestador central de inicio + LazyWelcomePopup
├── ProductDetailRenderer.tsx        # Orquestador obligatorio de vista /a/[productSlug]
├── shared/                          # Componentes transversales obligatorios y utilidades
│   ├── LumaBrandMark.tsx            # Identidad visual proporcionada del negocio
│   ├── LumaCopyrightBar.tsx         # Sello inferior centralizado y obligatorio de copyright + Lumbral
│   ├── LumaPaymentMethodsBar.tsx    # Bloque estandarizado de medios de pago colombianos en el footer
│   ├── LumaStoreFooter.tsx          # Footer estándar (monta LumaPaymentMethodsBar + LumaCopyrightBar)
│   ├── LumaSocialDock.tsx           # Accesos flotantes a redes sociales reales
│   ├── LumaSearchBar.tsx            # Buscador con debounce estricto de 1000ms (1s)
│   ├── LumaCategoryFilter.tsx       # Filtro táctil de 2 niveles (Categoría -> Subcategoría)
│   ├── LumaWelcomePopup.tsx         # Pop-up inicial aislado por sesión y por tienda
│   ├── AmbientEffectsOverlay.tsx    # Efectos CSS puros respetando motionLevel
│   ├── DefaultStorefrontShell.tsx   # Shell clásico (catalog-express)
│   └── islands/                     # Islas cliente mínimas (CartIsland, CatalogFilterIsland, etc.)
└── <template-id>/                   # Carpeta aislada por plantilla (ej. floral-catalog/)
    ├── index.ts                     # Exporta el Template y su ProductDetail dedicado
    ├── components/                  # Componentes visuales exclusivos (home, product detail, footer propio si aplica)
    └── utils/                       # Helpers puros, paletas o mapeos exclusivos de la plantilla
```

---

## 2. Segmentación Semántica en «Mi Página» (`/landing`)

El editor [MobileLandingEditor.tsx](file:///c:/dev/luma.co/components/dashboard/landing/MobileLandingEditor.tsx) organiza todas las opciones en **5 pestañas fijas orientadas al comerciante** (queda prohibido crear cajas genéricas tipo *«Ajustes de X»*):

1. **`Plantilla`:** selección de diseño base + puente informativo hacia `/configuraciones` (*Mi Negocio* para datos maestros: logo, nombre, horarios, dirección, ciudad, WhatsApp y redes).
2. **`Apariencia`:** sistema de color (`colorMode`: `"picker"` | `"palettes"` con `swatches` visuales | `"fixed"`), proporciones/columnas (`section: "appearance"`), tono/bordes (`surfaceAndRadius`) y movimiento (`motionLevel` + `ambientEffects`).
3. **`Portada`:** barra superior y chips de confianza (`section: "header"`), portada principal (`heroBannerImage`, `heroHeadline`, `heroSubheadline`, `heroCta` + `section: "hero"`) y carrusel integrado (`slides` con `slidesSupport`).
4. **`Catálogo y Pie`:** organización del listado (`section: "catalog"`), portadas de categorías raíz (`categoryCovers`), notas de ficha de producto (`section: "product"`) y **Pie de página y Medios de pago** (`PaymentMethodsPanel` + `section: "footer"`).
5. **`Pop-up`:** anuncio emergente inicial por sesión.

---

## 3. Las 10 Normas Obligatorias para Plantillas Actuales y Futuras

Verificadas automáticamente en `__tests__/unit/template-governance.test.tsx`:

1. **Cero Controles Fantasma:** toda capacidad en `true` dentro de `capabilities` y todo `key` en `paramSchema` ([registry.ts](file:///c:/dev/luma.co/lib/templates/registry.ts)) **debe ser consumido realmente** en el código de la plantilla.
2. **Clasificación Semántica Obligatoria (`section`):** todo `TemplateParamField` declara `section: "appearance" | "header" | "hero" | "catalog" | "product" | "footer"`.
3. **Prohibido Secuestrar Campos Estándar:**
   - `heroConfig.ctaLabel / ctaType / ctaUrl` es exclusivamente para un botón interactivo real. Etiquetas o insignias estáticas deben declararse en `paramSchema`.
   - Las barras superiores independientes del subtítulo de bienvenida deben declararse en `section: "header"`.
4. **Modo de Color Explícito (`colorMode`):**
   - `"picker"`: selector de color libre + presets (`themeConfig.primaryColor`).
   - `"palettes"`: paletas curadas con contraste WCAG AA y `swatches: [canvas, soft, accent]` obligatorios en sus opciones.
   - `"fixed"`: paleta fija propia de la plantilla (no debe heredar `primaryColor` residual de otra plantilla).
5. **Contrato Honesto de Carrusel (`slidesSupport`):** cuando `capabilities.slides` es `true`, debe especificarse `{ title, subtitle, mode: "standalone" | "hero-carousel" }` para pedir solo los textos que la plantilla dibuja.
6. **Dependencias Declarativas (`dependsOn`):** todo input subordinado a un switch booleano debe declarar `dependsOn: { key, equals: true }`.
7. **Preservación No Destructiva (`templateParamsById`):** toda plantilla lee sus parámetros con `resolveStoredTemplateParams(templateId, landing.themeConfig)` para que cambiar de diseño jamás borre las personalizaciones previas del negocio.
8. **Vista de Producto y Carrito Activo Obligatorios:** toda plantilla implementa `LumaTemplateProps` y `LumaProductDetailProps`, manteniendo buscador debounced a `1000ms`, filtro de 2 niveles y carrito activo (con `CartDrawer` estándar o propio vía `CartIsland`).
9. **Medios de Pago Colombianos en el Footer Original (`LumaPaymentMethodsBar` + `PaymentMethodLogo`):** el footer propio o compartido de toda plantilla (tanto en Inicio como en Ficha de Producto) **está obligado** a montar `<LumaPaymentMethodsBar footerConfig={landing.footerConfig} />`, permitiendo activar **Bold, Mercado Pago, Tarjeta débito y crédito, Nequi, Bancolombia y Daviplata** soportando imágenes en `.png`, `.webp`, `.jpg`, `.jpeg` o `.svg` (con respaldo automático en `/images/payments/generic.png`).
10. **Barra Centralizada Obligatoria de Copyright y Lumbral (`LumaCopyrightBar`):** queda prohibido escribir bloques de copyright manuales o enlaces sueltos a `lumbral.store` en plantillas individuales. Todo footer de plantilla debe cerrar montando `<LumaCopyrightBar tenant={tenant} />` (`data-luma-copyright="true"`).

---

## 4. Checklist para agregar una nueva plantilla

1. Añadir el ID a `TemplateId` en [landing.ts](file:///c:/dev/luma.co/lib/types/landing.ts).
2. Registrar su definición en `LUMA_TEMPLATES` ([registry.ts](file:///c:/dev/luma.co/lib/templates/registry.ts)) con `colorMode`, `capabilities` reales y `paramSchema` clasificado por `section`.
3. Crear `luma_templates/<nuevo-id>/` con su vista principal, su `ProductDetail` dedicado y su footer integrando `LumaPaymentMethodsBar` + `LumaCopyrightBar` (o reutilizando `LumaStoreFooter`).
4. Registrar el cargador dinámico en [TemplateRenderer.tsx](file:///c:/dev/luma.co/luma_templates/TemplateRenderer.tsx) y [ProductDetailRenderer.tsx](file:///c:/dev/luma.co/luma_templates/ProductDetailRenderer.tsx) (y `CartIsland.tsx` si aporta un drawer propio).
5. Ejecutar `npm run typecheck` y `npx vitest run __tests__/unit/template-governance.test.tsx` (ambos deben pasar sin errores).
