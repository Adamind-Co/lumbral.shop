# Redirección de subdominios a rutas (Cloudflare)

Objetivo: `negocio.lumbral.shop` → `https://lumbral.shop/negocio` (301), para que toda la autoridad
SEO se concentre en `lumbral.shop`. **Aún no está activa.** Este documento deja listo el paso a seguir.

## Antes de activarla

1. **DNS:** crear un registro comodín `*` (tipo A/AAAA o CNAME hacia el mismo destino que `lumbral.shop`)
   con el proxy de Cloudflare activado (nube naranja). Sin esto el subdominio no resuelve y la regla
   nunca se ejecuta. El certificado Universal SSL de Cloudflare cubre `*.lumbral.shop` (un nivel).
2. **Subdominios propios:** cualquier subdominio real (`www`, `app`, `api`, `mail`…) debe quedar fuera de
   la regla. Esos nombres ya están bloqueados como slug de tienda en `lib/slug.ts` (`RESERVED_SLUGS`),
   así que ninguna tienda puede quedarse con ellos. Si agregas otro subdominio propio, agrégalo también ahí.
3. **Slug = etiqueta DNS:** un slug de tienda solo usa letras, números y guiones, igual que un subdominio,
   así que la correspondencia es directa.

## Regla (Rules → Redirect Rules → Create rule)

- **Cuando:** Hostname *wildcard match* `*.lumbral.shop`
  y el host no sea `www.lumbral.shop` ni ninguno de los subdominios propios.
- **Entonces:** Dynamic redirect, expresión:

  ```
  concat("https://lumbral.shop/", http.host_label_1, http.request.uri)
  ```

  (en la interfaz con comodines: `https://*.lumbral.shop/*` → `https://lumbral.shop/${1}/${2}`),
  código **301**, conservar query string.

Para probar con una tienda real antes de activarla para todas, limita la expresión a un solo host
(`http.host eq "puerto-peludos.lumbral.shop"`) y amplíala después.

## Qué hace la app por su lado

- Cada página de tienda y de producto declara su URL canónica en `lumbral.shop/{slug}`, así que aunque
  alguien llegue por otro host los buscadores consolidan en la ruta.
- Si una tienda cambia de slug (`tenantRepository.changeSlug`), el slug viejo queda en `TenantSlugHistory`
  y sus URLs responden con redirección permanente a la nueva.
- `app/sitemap.ts` lista solo las tiendas visibles (los productos se descubren por los enlaces de cada tienda); `robots.ts` apunta a ese sitemap.

## Después de activarla

- Enviar `https://lumbral.shop/sitemap.xml` en Google Search Console.
- Revisar en "Páginas" que no aparezcan URLs de subdominio indexadas; con la 301 deberían ir saliendo.
