import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { requirePagePermission } from "@/lib/access/server";
import { isModuleEnabled } from "@/lib/access/policy";
import { buildCatalogFullUrl } from "@/lib/config/catalog-url";
import { resolveTimeZone, toDateKey } from "@/lib/time/zoned";
import { resolveSubjectLabel } from "@/lib/modules/scheduling/agenda-data";
import { schedulingRepository } from "@/lib/modules/scheduling/scheduling.repository";
import { AgendaSettingsClient } from "@/components/scheduling/settings/AgendaSettingsClient";
import type { WeeklyWindow } from "@/lib/modules/scheduling/domain/scheduling.types";

export const metadata: Metadata = { title: "Configurar agenda | Lumbral" };

export default async function AgendaSettingsPage() {
  const access = await requirePagePermission("scheduling.settings");
  const session = await getSession();
  if (!session) redirect("/login");
  const tenantId = session.tenantId;

  await schedulingRepository.ensureDefaultResource(tenantId);
  const [settings, inputs, resources, services, blocks] = await Promise.all([
    schedulingRepository.getSettings(tenantId),
    schedulingRepository.getAvailabilityInputs(tenantId),
    schedulingRepository.listResources(tenantId, true),
    schedulingRepository.listServices(tenantId),
    schedulingRepository.listBlocks(tenantId),
  ]);
  const timeZone = resolveTimeZone(inputs.tenant?.timezone);
  const rulesByResource: Record<string, WeeklyWindow[]> = Object.fromEntries(inputs.byResource);

  return (
    <AgendaSettingsClient
      settings={settings}
      storeRules={inputs.storeRules}
      businessHours={inputs.businessHours}
      rulesByResource={rulesByResource}
      resources={resources}
      services={services}
      blocks={blocks.map((b) => ({ ...b, startsAt: b.startsAt.toISOString(), endsAt: b.endsAt.toISOString() }))}
      timeZone={timeZone}
      today={toDateKey(new Date(), timeZone)}
      publicUrl={`${buildCatalogFullUrl(inputs.tenant?.slug ?? "")}/agendar`}
      whatsappEnabled={isModuleEnabled(access, "whatsapp")}
      storeWhatsapp={inputs.tenant?.whatsappNumber?.replace(/\D/g, "") || null}
      storeName={inputs.tenant?.name ?? ""}
      storeAddress={[inputs.tenant?.address, inputs.tenant?.city].filter(Boolean).join(", ") || null}
      hasSubject={Boolean(
        resolveSubjectLabel(settings.subjectKind, inputs.tenant?.businessCategory, inputs.tenant?.landingConfig?.templateId)
      )}
    />
  );
}
