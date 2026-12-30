import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCachedTenantBySlug } from "@/lib/repositories/cached-data";
import { schedulingRepository } from "@/lib/modules/scheduling/scheduling.repository";
import { resolveSubjectLabel } from "@/lib/modules/scheduling/agenda-data";
import { POLICY_VERSION, consentPurpose } from "@/lib/modules/customers/domain/consent";
import { formatDateKeyLong } from "@/lib/time/zoned";
import styles from "./page.module.css";

export const metadata: Metadata = {
  title: "Tratamiento de datos personales",
  robots: { index: false, follow: true },
};

export default async function StoreDataPolicyPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const tenant = await getCachedTenantBySlug(slug);
  if (!tenant) notFound();
  const [settings, inputs] = await Promise.all([
    schedulingRepository.getSettings(tenant.id),
    schedulingRepository.getAvailabilityInputs(tenant.id),
  ]);
  const subject = resolveSubjectLabel(settings.subjectKind, inputs.tenant?.businessCategory, inputs.tenant?.landingConfig?.templateId);
  const phone = inputs.tenant?.whatsappNumber?.replace(/\D/g, "");
  const address = [inputs.tenant?.address, inputs.tenant?.city].filter(Boolean).join(", ");

  return (
    <main className={styles.page}>
      <h1>Tratamiento de datos personales en {tenant.name}</h1>
      <p>
        Esta política explica qué datos guardamos cuando reservas una cita, para qué los usamos y cómo puedes consultarlos o
        eliminarlos, según la Ley 1581 de 2012 y el Decreto 1377 de 2013 de Colombia.
      </p>

      <h2>Quién responde por tus datos</h2>
      <p>
        {tenant.name} es responsable del tratamiento.
        {address && ` Dirección: ${address}.`}
        {phone && (
          <>
            {" "}
            WhatsApp: <a href={`https://wa.me/${phone}`}>+{phone}</a>.
          </>
        )}{" "}
        Lumbral, la plataforma donde funciona esta agenda, los trata como encargado, por cuenta del negocio. Contacto:{" "}
        <a href="mailto:soporte@lumbral.shop">soporte@lumbral.shop</a>.
      </p>

      <h2>Qué datos guardamos</h2>
      <ul>
        <li>Tu nombre y tu número de WhatsApp.</li>
        {subject && <li>El nombre de tu {subject.label.toLowerCase()} y los datos de su ficha que compartas con el negocio.</li>}
        <li>Tus citas, los servicios que recibes y los comentarios que escribas al reservar.</li>
        <li>Las autorizaciones que diste o retiraste, con su fecha y su texto.</li>
      </ul>

      <h2>Para qué los usamos</h2>
      <p>Hay dos autorizaciones y cada una se pide por separado.</p>
      <p>
        <strong>Gestionar tus citas (necesaria para reservar).</strong> {consentPurpose("SERVICE", tenant.name, subject?.label)}
      </p>
      <p>
        <strong>Avisos por WhatsApp (opcional).</strong> {consentPurpose("FOLLOW_UP", tenant.name)} Si no la aceptas, puedes reservar
        igual.
      </p>
      <p>Si ya reservaste antes y autorizaste el uso de tus datos, al escribir tu número verás tu primer nombre{subject ? ` y el nombre de tus ${subject.pluralLabel.toLowerCase()}` : ""}.</p>

      <p>
        También medimos cómo se usa el sitio con Umami, Microsoft Clarity y Google Analytics; Clarity y Google Analytics usan
        cookies. Los datos que escribes al reservar se ocultan en esas mediciones. Más información en la{" "}
        <Link href="/privacy">política de privacidad de Lumbral</Link>.
      </p>

      <h2>Tus derechos</h2>
      <ul>
        <li>Conocer, actualizar y corregir tus datos.</li>
        <li>Pedir prueba de la autorización que diste.</li>
        <li>Saber qué uso se les ha dado.</li>
        <li>Retirar la autorización o pedir que se eliminen, salvo que exista un deber legal o contractual de conservarlos.</li>
        <li>Presentar quejas ante la Superintendencia de Industria y Comercio.</li>
      </ul>

      <h2>Cómo ejercerlos</h2>
      <p>
        {phone ? (
          <>
            Escribe a {tenant.name} por <a href={`https://wa.me/${phone}`}>WhatsApp</a>
          </>
        ) : (
          <>Escribe a {tenant.name}</>
        )}{" "}
        o a <a href="mailto:soporte@lumbral.shop">soporte@lumbral.shop</a>. Las consultas se responden en máximo 10 días hábiles y los
        reclamos en máximo 15 días hábiles. También puedes dejar de recibir los avisos de próxima cita desde el enlace de tu cita.
      </p>

      <h2>Cuánto tiempo los conservamos</h2>
      <p>Mientras seas cliente del negocio o hasta que pidas eliminarlos, y durante el tiempo que exija la ley.</p>

      <p className={styles.version}>Vigente desde el {formatDateKeyLong(POLICY_VERSION)} de {POLICY_VERSION.slice(0, 4)}.</p>
      <Link href={`/${slug}/agendar`}>Volver a la reserva</Link>
    </main>
  );
}
