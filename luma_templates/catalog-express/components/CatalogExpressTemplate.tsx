import React from "react";
import type { LumaTemplateProps } from "../../contracts";
import { DefaultStorefrontShell } from "../../shared/DefaultStorefrontShell";

/**
 * Plantilla Catálogo Express:
 * Portada compacta para ir directo al catálogo de artículos.
 */
export function CatalogExpressTemplate(props: LumaTemplateProps) {
  return <DefaultStorefrontShell {...props} />;
}
