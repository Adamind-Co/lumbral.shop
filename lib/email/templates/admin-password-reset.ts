import { escapeHtml, renderLumaEmailLayout, type RenderedEmailTemplate } from "./layout";

export type AdminPasswordResetEmailParams = {
  name: string;
  resetUrl: string;
  expiresMinutes: number;
};

/**
 * Builds the Spanish password-reset email triggered exclusively from the SuperAdmin panel.
 */
export function buildAdminPasswordResetEmail(
  params: AdminPasswordResetEmailParams
): RenderedEmailTemplate {
  const displayName = params.name.trim() || "Usuario";
  const safeName = escapeHtml(displayName);
  const minutes = Math.max(1, Math.round(params.expiresMinutes));

  const subject = "Restablece tu contraseña en Lumbral";

  const bodyHtml = `
    <p style="margin:0 0 14px 0;">Hola <strong>${safeName}</strong>,</p>
    <p style="margin:0 0 14px 0;">
      El equipo de administración de Lumbral generó un enlace de un solo uso para que puedas elegir una nueva contraseña y acceder nuevamente a tu cuenta.
    </p>
    <div style="margin:16px 0;padding:14px 16px;background-color:#FAF6F0;border:1px solid #E5DDD0;border-radius:12px;font-size:13.5px;color:#4B524D;">
      Este enlace vence en <strong>${minutes} minutos</strong> y solo puede utilizarse una vez. Al guardar tu nueva contraseña, se cerrarán tus sesiones anteriores por seguridad.
    </div>
    <p style="margin:0;">Si no solicitaste o esperabas este cambio, puedes ignorar este correo de forma segura.</p>
  `;

  const html = renderLumaEmailLayout({
    preheader: `Enlace de restablecimiento de contraseña válido por ${minutes} minutos`,
    eyebrow: "Seguridad de cuenta",
    heading: "Restablecer contraseña",
    bodyHtml,
    ctaLabel: "Restablecer contraseña",
    ctaUrl: params.resetUrl,
    footerNote:
      "Este enlace fue emitido únicamente por el panel de administración de Lumbral. Si tienes dudas, contacta a soporte.",
  });

  const text = [
    `Hola ${displayName},`,
    "",
    "El equipo de administración de Lumbral generó un enlace de un solo uso para restablecer tu contraseña.",
    `Enlace (válido por ${minutes} minutos): ${params.resetUrl}`,
    "",
    "Si no esperabas este correo, puedes ignorarlo con tranquilidad.",
  ].join("\n");

  return {
    subject,
    html,
    text,
  };
}
