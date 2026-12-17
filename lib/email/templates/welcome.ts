import { escapeHtml, renderLumaEmailLayout, type RenderedEmailTemplate } from "./layout";

export type WelcomeEmailParams = {
  name: string;
  email: string;
  businessName?: string | null;
  loginUrl: string;
  storefrontUrl?: string | null;
};

/**
 * Builds the Spanish welcome email sent after account creation without ever including passwords.
 */
export function buildWelcomeEmail(params: WelcomeEmailParams): RenderedEmailTemplate {
  const displayName = params.name.trim() || "Hola";
  const safeName = escapeHtml(displayName);
  const safeEmail = escapeHtml(params.email);
  const business = params.businessName?.trim() || null;
  const safeBusiness = business ? escapeHtml(business) : null;
  const storefrontUrl = params.storefrontUrl?.trim() || null;
  const safeStorefrontUrl = storefrontUrl ? escapeHtml(storefrontUrl) : null;

  const subject = business
    ? `¡Bienvenido a Lumbral! Tu cuenta para ${business} está lista`
    : "¡Bienvenido a Lumbral! Tu cuenta está lista";

  const businessParagraph = safeBusiness
    ? `<p style="margin:0 0 14px 0;">Tu espacio para <strong>${safeBusiness}</strong> ya quedó configurado en Lumbral.</p>`
    : `<p style="margin:0 0 14px 0;">Tu cuenta ya está activa y lista para empezar a gestionar tu catálogo en Lumbral.</p>`;

  const storefrontHtml = safeStorefrontUrl
    ? `<p style="margin:12px 0 0 0;font-size:14px;color:#4B524D;">Enlace público de tu tienda: <a href="${safeStorefrontUrl}" style="color:#0F3D24;font-weight:600;text-decoration:underline;">${safeStorefrontUrl}</a></p>`
    : "";

  const bodyHtml = `
    <p style="margin:0 0 14px 0;">Hola <strong>${safeName}</strong>,</p>
    ${businessParagraph}
    <div style="margin:16px 0;padding:14px 16px;background-color:#FAF6F0;border:1px solid #E5DDD0;border-radius:12px;font-size:14px;color:#111512;">
      <strong>Correo de acceso:</strong> ${safeEmail}
    </div>
    ${storefrontHtml}
    <p style="margin:14px 0 0 0;">Ingresa a tu panel para personalizar tus productos, horarios y pedidos por WhatsApp.</p>
  `;

  const html = renderLumaEmailLayout({
    preheader: subject,
    eyebrow: "Bienvenida a Lumbral",
    heading: `¡Hola, ${displayName}!`,
    bodyHtml,
    ctaLabel: "Ingresar a mi panel",
    ctaUrl: params.loginUrl,
    footerNote:
      "Por tu seguridad, nunca enviamos tu contraseña por correo electrónico. Este mensaje fue enviado automáticamente por Lumbral.",
  });

  const textLines = [
    `Hola ${displayName},`,
    "",
    business
      ? `¡Bienvenido a Lumbral! Tu cuenta para ${business} ya está lista.`
      : "¡Bienvenido a Lumbral! Tu cuenta ya está lista.",
    `Correo de acceso: ${params.email}`,
    ...(storefrontUrl ? [`Enlace público de tu tienda: ${storefrontUrl}`] : []),
    "",
    `Ingresar a tu panel: ${params.loginUrl}`,
    "",
    "Por tu seguridad, nunca enviamos tu contraseña por correo electrónico.",
  ];

  return {
    subject,
    html,
    text: textLines.join("\n"),
  };
}
