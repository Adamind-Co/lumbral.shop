import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { resolvePublicBooking } from "@/lib/modules/scheduling/public-booking";
import { schedulingRepository } from "@/lib/modules/scheduling/scheduling.repository";
import { customerRepository } from "@/lib/modules/customers/customer.repository";
import { ManageAppointmentClient } from "@/components/scheduling/public/ManageAppointmentClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Mi cita",
  robots: { index: false, follow: false },
};

/** Request-time check; this page is dynamic so it runs per request. */
function isUpcoming(iso: string): boolean {
  return new Date(iso).getTime() > Date.now();
}

export default async function ManageAppointmentPage({ params }: { params: Promise<{ slug: string; token: string }> }) {
  const { slug, token } = await params;
  const ctx = await resolvePublicBooking(slug);
  if (!ctx.ok) notFound();
  const appointment = await schedulingRepository.findByPublicToken(ctx.tenant.id, token);
  if (!appointment) notFound();
  const customer = await customerRepository.getById(ctx.tenant.id, appointment.customer.id);

  return (
    <ManageAppointmentClient
      slug={ctx.tenant.slug}
      token={token}
      storeName={ctx.tenant.name}
      timeZone={ctx.timeZone}
      whatsappNumber={ctx.tenant.whatsappNumber}
      isUpcoming={isUpcoming(appointment.startsAt)}
      followUp={Boolean(customer?.customer.followUpConsentAt)}
      appointment={{
        status: appointment.status,
        startsAt: appointment.startsAt,
        endsAt: appointment.endsAt,
        services: appointment.items.map((i) => i.name),
        subjectName: appointment.subject?.name ?? null,
      }}
    />
  );
}
