import { serializeJsonLd } from "@/lib/storefront/structured-data";

/** Renders schema.org structured data for crawlers (server component, no client JS). */
export function JsonLd({ data }: { data: Record<string, unknown> | Record<string, unknown>[] }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }}
    />
  );
}
