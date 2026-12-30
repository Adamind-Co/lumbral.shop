/**
 * Access-control registry: which modules a store can have, and which actions a
 * member can perform inside them. Pure data so it can be imported from client
 * components (sidebar) and server code alike.
 *
 * Effective access = module enabled for the tenant  AND  member's role grants the permission.
 */

export const MODULES = {
  dashboard: {
    label: "Inicio y analítica",
    description: "Resumen del negocio y métricas de la tienda.",
    defaultEnabled: true,
    core: true,
  },
  products: {
    label: "Productos",
    description: "Maestro de productos, variantes y servicios.",
    defaultEnabled: true,
    core: true,
  },
  catalog: {
    label: "Catálogo",
    description: "Publicación de productos en la página pública.",
    defaultEnabled: true,
    core: true,
  },
  inventory: {
    label: "Inventario",
    description: "Bodegas, ubicaciones, lotes, conteos y alertas de stock.",
    defaultEnabled: true,
    core: false,
  },
  store: {
    label: "Mi tienda",
    description: "Diseño de página, datos de contacto, horarios y medios de pago.",
    defaultEnabled: true,
    core: true,
  },
  customers: {
    label: "Clientes",
    description: "Base de clientes y sus fichas (por ejemplo, mascotas).",
    defaultEnabled: false,
    core: false,
  },
  scheduling: {
    label: "Agenda",
    description: "Citas, disponibilidad, bloqueos y reserva en línea.",
    defaultEnabled: false,
    core: false,
  },
  followup: {
    label: "Seguimiento de clientes",
    description: "Sugerencias para recuperar clientes, lista de espera y métricas de retorno.",
    defaultEnabled: false,
    core: false,
  },
  whatsapp: {
    label: "Recordatorios por WhatsApp",
    description: "Recordatorios automáticos de citas al cliente y resumen diario al negocio.",
    defaultEnabled: false,
    core: false,
  },
} as const satisfies Record<
  string,
  { label: string; description: string; defaultEnabled: boolean; core: boolean }
>;

export type ModuleKey = keyof typeof MODULES;
export const MODULE_KEYS = Object.keys(MODULES) as ModuleKey[];

/** Modules that depend on another module being enabled. */
export const MODULE_DEPENDENCIES: Partial<Record<ModuleKey, ModuleKey[]>> = {
  scheduling: ["customers"],
  followup: ["scheduling"],
  whatsapp: ["scheduling"],
};

export const PERMISSIONS = {
  "dashboard.view": { module: "dashboard", label: "Ver inicio y analítica" },
  "products.view": { module: "products", label: "Ver productos" },
  "products.manage": { module: "products", label: "Crear y editar productos" },
  "catalog.manage": { module: "catalog", label: "Publicar y ordenar el catálogo" },
  "inventory.view": { module: "inventory", label: "Ver inventario" },
  "inventory.manage": { module: "inventory", label: "Mover stock, conteos y ajustes" },
  "store.design": { module: "store", label: "Editar el diseño de la página" },
  "store.settings": { module: "store", label: "Editar datos, horarios y pagos de la tienda" },
  "customers.view": { module: "customers", label: "Ver clientes" },
  "customers.manage": { module: "customers", label: "Crear y editar clientes" },
  "scheduling.view": { module: "scheduling", label: "Ver la agenda" },
  "scheduling.manage": { module: "scheduling", label: "Crear, mover y cancelar citas" },
  "scheduling.settings": { module: "scheduling", label: "Configurar disponibilidad y reserva en línea" },
  "followup.view": { module: "followup", label: "Ver seguimiento de clientes" },
  "followup.manage": { module: "followup", label: "Contactar clientes y configurar el seguimiento" },
  "whatsapp.settings": { module: "whatsapp", label: "Configurar WhatsApp y recordatorios" },
  "team.manage": { module: "store", label: "Gestionar miembros y roles" },
  "billing.view": { module: "store", label: "Ver plan y facturación" },
  "support.use": { module: "dashboard", label: "Abrir tickets de soporte" },
} as const satisfies Record<string, { module: ModuleKey; label: string }>;

export type Permission = keyof typeof PERMISSIONS;
export const PERMISSION_KEYS = Object.keys(PERMISSIONS) as Permission[];

export function isPermission(value: unknown): value is Permission {
  return typeof value === "string" && value in PERMISSIONS;
}

export function isModuleKey(value: unknown): value is ModuleKey {
  return typeof value === "string" && value in MODULES;
}

/**
 * Built-in role presets. OWNER is implicit for members without a tenant role
 * (every account created before roles existed keeps full access).
 */
export const SYSTEM_ROLE_PRESETS = {
  OWNER: {
    name: "Propietario",
    description: "Acceso total a la tienda.",
    permissions: PERMISSION_KEYS,
  },
  STAFF: {
    name: "Equipo",
    description: "Opera la agenda y los clientes; consulta productos e inventario.",
    permissions: [
      "dashboard.view",
      "products.view",
      "inventory.view",
      "customers.view",
      "customers.manage",
      "scheduling.view",
      "scheduling.manage",
      "followup.view",
      "followup.manage",
      "support.use",
    ] satisfies Permission[],
  },
} as const;

export type SystemRoleKey = keyof typeof SYSTEM_ROLE_PRESETS;

/** Dashboard route prefixes and the permission each one needs. Longest prefix wins. */
export const ROUTE_PERMISSIONS: ReadonlyArray<{ prefix: string; permission: Permission }> = [
  { prefix: "/dashboard/inicio", permission: "dashboard.view" },
  { prefix: "/dashboard/analitica", permission: "dashboard.view" },
  { prefix: "/dashboard/productos", permission: "products.view" },
  { prefix: "/dashboard/inventario", permission: "inventory.view" },
  { prefix: "/dashboard/catalogo", permission: "catalog.manage" },
  { prefix: "/dashboard/tienda/diseno", permission: "store.design" },
  { prefix: "/dashboard/tienda/configuraciones", permission: "store.settings" },
  { prefix: "/dashboard/tienda/equipo", permission: "team.manage" },
  { prefix: "/dashboard/clientes", permission: "customers.view" },
  { prefix: "/dashboard/seguimiento", permission: "followup.view" },
  { prefix: "/dashboard/agenda/configuracion", permission: "scheduling.settings" },
  { prefix: "/dashboard/agenda", permission: "scheduling.view" },
  { prefix: "/dashboard/plan", permission: "billing.view" },
  { prefix: "/dashboard/soporte", permission: "support.use" },
];
