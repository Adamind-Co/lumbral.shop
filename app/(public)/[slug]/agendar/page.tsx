import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { resolvePublicBooking } from "@/lib/modules/scheduling/public-booking";
import { schedulingRepository } from "@/lib/modules/scheduling/scheduling.repository";
import { toDateKey } from "@/lib/time/zoned";
import { PublicBookingClient } from "@/components/scheduling/public/PublicBookingClient";

export const dynamic = "force-dynamic";

interface Props {
  params: Promise<{ slug: string }>;
  searchParams?: Promise<{ servicio?: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const ctx = await resolvePublicBooking(slug);
  return {
    title: ctx.ok ? `Reservar cita — ${ctx.tenant.name}` : "Reservar cita",
    robots: { index: false, follow: true },
  };
}

export default async function PublicBookingPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const ctx = await resolvePublicBooking(slug);
  if (!ctx.ok) {
    if (ctx.reason === "not_found") notFound();
    const phone = ctx.whatsappNumber?.replace(/\D/g, "");
    return (
      <main style={{ maxWidth: 480, margin: "0 auto", padding: "64px 20px", textAlign: "center", fontFamily: "Inter, sans-serif" }}>
        <h1 style={{ fontSize: "1.375rem", margin: "0 0 8px" }}>{ctx.storeName ?? "Reservas"}</h1>
        <p style={{ color: "#4B524D", margin: "0 0 20px" }}>
          {ctx.reason === "paused"
            ? "Esta tienda no está disponible en este momento."
            : "Este negocio agenda sus citas directamente. Escríbele para reservar."}
        </p>
        {phone && ctx.reason === "disabled" && (
          <a href={`https://wa.me/${phone}`} style={{ color: "#4F46E5", fontWeight: 600 }}>
            Escribir por WhatsApp
          </a>
        )}
        <p style={{ marginTop: 24 }}>
          <Link href={`/${slug}`} style={{ color: "#4B524D" }}>
            Volver a la tienda
          </Link>
        </p>
      </main>
    );
  }

  const services = (await schedulingRepository.listServices(ctx.tenant.id)).filter((s) => s.bookableOnline);
  const requested = (await searchParams)?.servicio ?? null;

  return (
    <PublicBookingClient
      slug={ctx.tenant.slug}
      storeName={ctx.tenant.name}
      logoUrl={ctx.tenant.logoUrl}
      brandColor={/^#[0-9a-fA-F]{6}$/.test(ctx.tenant.brandColor) ? ctx.tenant.brandColor : "#4F46E5"}
      whatsappNumber={ctx.tenant.whatsappNumber}
      timeZone={ctx.timeZone}
      today={toDateKey(new Date(), ctx.timeZone)}
      maxAdvanceDays={ctx.settings.maxAdvanceDays}
      publicNote={ctx.settings.publicNote}
      confirmation={ctx.settings.publicConfirmation}
      services={services}
      subjectLabel={ctx.subjectProfile?.label ?? null}
      initialServiceId={requested && services.some((s) => s.productId === requested) ? requested : null}
    />
  );
}
