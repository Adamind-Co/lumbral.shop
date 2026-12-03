# Luma Templates — Arquitectura y Contexto

Este directorio contiene el motor de plantillas de **Luma**. Todas las plantillas comparten un **contrato único** para que los negocios puedan cambiar de diseño en 1 toque sin perder contenido, catálogo, tema, buscador, fichas E-Commerce, pop-up ni flujo de pedidos por WhatsApp.

---

## 1. Estructura de carpetas obligatoria

```text
luma_templates/
├── CONTEXT.md                 # Este archivo de contexto
├── contracts.ts               # Contrato único (LumaTemplateProps, LumaProductDetailProps, LumaTenantContext)
├── TemplateRenderer.tsx       # Orquestador central que mapea templateId -> componente + LumaWelcomePopup
├── ProductDetailRenderer.tsx  # Orquestador obligatorio que mapea templateId -> vista /a/[productSlug] propia
├── shared/                    # Utilidades y shells compartidos entre plantillas
│   ├── themeVars.ts           # buildLumaThemeVars() y isSectionVisible()
│   ├── LumaBrandMark.tsx      # Logo proporcionado del negocio (sin inundar la pantalla)
│   ├── LumaSearchBar.tsx      # Buscador con debounce estricto de 1000ms (1s) y sugerencias
│   ├── LumaCategoryFilter.tsx # Filtro táctil de categorías y subcategorías (2 niveles)
│   ├── LumaWelcomePopup.tsx   # Pop-up de inicio por sesión y por tienda (sessionStorage)
│   ├── useStorefrontCatalogState.ts # Estado unificado de filtros, búsqueda y precios
│   ├── useProductDetailState.ts     # Hook de estado para galería, variantes, descuentos y carrito
│   ├── useCartDrawerState.ts        # Lógica compartida de checkout por WhatsApp para CartDrawer
│   └── DefaultStorefrontShell.tsx
└── <template-id>/             # Carpeta aislada por plantilla (ej. boutique-minimal/)
    ├── index.ts               # Exporta el Template y su ProductDetail dedicado
    ├── components/            # Componentes visuales exclusivos (home + product detail)
    └── utils/                 # Helpers, constantes o cálculos propios de esta plantilla
```

---

## 2. Contrato único (`LumaTemplateProps`)

Definido en [contracts.ts](file:///c:/dev/luma.co/luma_templates/contracts.ts). Toda plantilla recibe:
- `tenant`: datos del negocio (`name`, `slug`, `logoUrl`, `whatsappUrl`, `isStoreOpen`, `businessHours`, redes, etc.).
- `landing`: `LandingPayload` normalizado (`templateId`, `heroConfig`, `slidesConfig`, `themeConfig`, `sectionsConfig`, `popupConfig`).
- `categories`: árbol de categorías raíz con `subcategories` anidadas y artículos (`slug`, `images`, `compareAtPrice`, `discount`, `details`, `modifierGroups`).
- `isPreview?`: cuando es `true` (en [MobileLandingEditor.tsx](file:///c:/dev/luma.co/components/dashboard/landing/MobileLandingEditor.tsx)), la plantilla debe renderizar una vista previa limpia sin el carrito interactivo completo ni el pop-up.

---

## 3. Reglas invariantes para toda plantilla nueva

1. **Separación Contenido / Diseño:** nunca hardcodear textos del negocio, productos ni números de WhatsApp; consumir siempre `tenant`, `landing` y `categories`.
2. **Disposición fija definida por la plantilla:** la estructura y orden de secciones los define cada plantilla (`ALLOW_DASHBOARD_SECTION_EDITING = false` en `lib/types/landing.ts`).
3. **Identidad visual proporcionada (`LumaBrandMark`):** toda plantilla debe mostrar el logo del cliente con dimensiones controladas y legibles, sin saturar la pantalla.
4. **Buscador Inteligente Debounced a 1s (`LumaSearchBar`):** incluir buscador con sugerencias que espera **1000 ms** tras terminar de escribir antes de consultar `/api/storefront/[slug]/search`.
5. **Categorías y Subcategorías (`LumaCategoryFilter`):** soportar filtrado de 2 niveles (Categoría → Subcategoría).
6. **Vista de Producto Propia por Plantilla (`ProductDetailRenderer` + `/[slug]/a/[productSlug]`):** TODA plantilla está obligada en tiempo de compilación (`LumaProductDetailComponentMap`) a implementar su propia vista de detalle de producto coherente con su diseño visual (no se comparte una vista genérica entre plantillas), incluyendo galería multi-foto, motor de descuentos (`computeProductPricing`), descripción, recomendaciones/guías y carrito activo.
7. **Carrito Siempre Activo y `CartDrawer` Extensible (`useStorefrontCart` + `CartIsland`):** todas las plantillas y sus vistas de producto implementan el carrito y el botón de pedido de forma obligatoria en modo público (`!isPreview`). Por defecto `CartIsland` usa `components/public/CartDrawer.tsx`, pero una plantilla puede registrar su propio `CartDrawer` (`LumaCartDrawerProps` en `contracts.ts`) reutilizando `useCartDrawerState` para mantener la lógica de WhatsApp unificada.
8. **Pop-up de Inicio por Sesión y por Tienda (`LumaWelcomePopup`):** renderizado por `TemplateRenderer` guardando el cierre explícito del usuario en `sessionStorage` con alcance por tienda (`tienda-uno` vs `tienda-dos`). Si se cierra en una tienda no vuelve a abrir en la misma sesión para esa tienda, pero sí se muestra al visitar otra tienda distinta.
9. **Color Predominante (Opcional por Plantilla):** las plantillas que exponen color personalizable activan `primaryColorPicker: true`; las de paleta fija (como `urban-catalog`) lo desactivan en `capabilities` para no confundir al cliente.
10. **Redes Sociales Flotantes (`LumaSocialDock`) y Footer Estándar o Dedicado:** obligatorios en modo público (`!isPreview`) consumiendo los datos reales de `tenant`.
11. **Efectos y Cero Loadings Eternos:** `AmbientEffectsOverlay` CSS puro respetando `motionLevel` y `prefers-reduced-motion`.

---

## 4. Plantillas Autodescriptivas en `/landing` (`TemplateCapabilities` + `paramSchema`)

El editor `/landing` ([MobileLandingEditor.tsx](file:///c:/dev/luma.co/components/dashboard/landing/MobileLandingEditor.tsx)) **no asume** que todas las plantillas tienen los mismos controles. Cada entrada en `LUMA_TEMPLATES` ([registry.ts](file:///c:/dev/luma.co/lib/templates/registry.ts)) es autodescriptiva:

1. **`capabilities` (`TemplateCapabilities`):** controla qué pestañas y secciones aparecen en `/landing`:
   - `heroBannerImage`, `heroHeadline`, `heroSubheadline`, `heroCta`: visibilidad de campos en la pestaña **Portada**.
   - `slides`: muestra u oculta la pestaña **Carrusel**.
   - `popup`: muestra u oculta la pestaña **Anuncio**.
   - `categoryCovers`: habilita la pestaña **Categorías** en `/landing` (`CategoryCoversPanel` + `updateCategoryCoverAction`) para editar portadas **únicamente de categorías raíz (`parentId === null`)**; las subcategorías quedan excluidas.
   - `primaryColorPicker`: muestra u oculta el selector de color predominante.
   - `ambientEffects`: muestra u oculta efectos estacionales y nivel de movimiento.
2. **`paramSchema` (`TemplateParamField[]`):** define parámetros exclusivos de cada plantilla (`boolean`, `select`, `text`). `TemplateParamsPanel` los renderiza dinámicamente en `/landing`, `landing-schema.ts` los sanitiza al guardar/leer dentro de `themeConfig.templateParams`, y cada plantilla los consume con `resolveTemplateParams(templateId, landing.themeConfig.templateParams)`.

---

## 5. Cómo agregar una nueva plantilla (Checklist)

1. Agregar el nuevo ID al tipo `TemplateId` en [lib/types/landing.ts](file:///c:/dev/luma.co/lib/types/landing.ts).
2. Registrar su metadata, `capabilities`, `paramSchema` y `previewImage` en `LUMA_TEMPLATES` dentro de [lib/templates/registry.ts](file:///c:/dev/luma.co/lib/templates/registry.ts) (`VALID_TEMPLATES` en `landing-schema.ts` se deriva automáticamente de `LUMA_TEMPLATES`). Cargar su imagen en `public/images/templates/<id>.png` o vía `/a/g/s` → Plantillas.
3. Crear la carpeta `luma_templates/<nuevo-id>/` implementando tanto `LumaTemplateProps` (portada/catálogo con carrito activo) como `LumaProductDetailProps` (vista `/a/[productSlug]` acorde a la estética de esa plantilla) y, si aplica, su `CartDrawer` propio conectado en `CartIsland.tsx`.
4. Registrar el componente principal en `TEMPLATE_COMPONENTS` ([TemplateRenderer.tsx](file:///c:/dev/luma.co/luma_templates/TemplateRenderer.tsx)) y su vista de producto en `PRODUCT_DETAIL_COMPONENTS` ([ProductDetailRenderer.tsx](file:///c:/dev/luma.co/luma_templates/ProductDetailRenderer.tsx)). TypeScript bloqueará el build si falta cualquiera de los dos.
5. Verificar con `npm run typecheck` y probar la vista previa en `/landing`, la tienda pública `/[slug]` y la vista de producto `/[slug]/a/[productSlug]`.
