export type RenderedEmailTemplate = {
  subject: string;
  html: string;
  text: string;
};

export type LumaEmailLayoutParams = {
  preheader: string;
  eyebrow: string;
  heading: string;
  bodyHtml: string;
  ctaLabel: string;
  ctaUrl: string;
  footerNote: string;
};

/**
 * Escapes HTML special characters for safe interpolation inside HTML email templates.
 */
export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/**
 * Renders the shared Lumbral branded HTML shell for transactional emails.
 */
export function renderLumaEmailLayout(params: LumaEmailLayoutParams): string {
  const safePreheader = escapeHtml(params.preheader);
  const safeEyebrow = escapeHtml(params.eyebrow);
  const safeHeading = escapeHtml(params.heading);
  const safeCtaLabel = escapeHtml(params.ctaLabel);
  const safeCtaUrl = escapeHtml(params.ctaUrl);
  const safeFooterNote = escapeHtml(params.footerNote);

  return `<!DOCTYPE html>
<html lang="es">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${safeHeading}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#FAF6F0;color:#111512;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${safePreheader}</div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#FAF6F0;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#FFFFFF;border:1px solid #E5DDD0;border-radius:20px;overflow:hidden;">
            <tr>
              <td style="padding:28px 32px 0 32px;">
                <table role="presentation" cellspacing="0" cellpadding="0">
                  <tr>
                    <td style="vertical-align:middle;padding-right:10px;">
                      <span style="display:inline-block;width:28px;height:28px;line-height:28px;text-align:center;border-radius:8px;background-color:#111512;color:#FAF6F0;font-weight:800;font-size:15px;">L</span>
                    </td>
                    <td style="vertical-align:middle;">
                      <span style="font-size:18px;font-weight:800;letter-spacing:-0.02em;color:#111512;">Lumbral</span>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td style="padding:24px 32px 8px 32px;">
                <span style="display:inline-block;padding:5px 12px;border-radius:999px;background-color:#FFF0E8;color:#F25C19;font-size:12px;font-weight:700;letter-spacing:0.04em;text-transform:uppercase;">${safeEyebrow}</span>
                <h1 style="margin:14px 0 12px 0;font-size:24px;line-height:1.25;font-weight:800;letter-spacing:-0.02em;color:#111512;">${safeHeading}</h1>
              </td>
            </tr>
            <tr>
              <td style="padding:0 32px 24px 32px;font-size:15px;line-height:1.6;color:#4B524D;">
                ${params.bodyHtml}
                <div style="margin:26px 0 18px 0;">
                  <a href="${safeCtaUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:14px 26px;border-radius:999px;background-color:#0F3D24;color:#FFFFFF;text-decoration:none;font-size:15px;font-weight:700;">
                    ${safeCtaLabel}
                  </a>
                </div>
                <p style="margin:0;font-size:12.5px;line-height:1.5;color:#707772;word-break:break-all;">
                  Si el botón no funciona, copia y pega este enlace en tu navegador:<br />
                  <a href="${safeCtaUrl}" style="color:#0F3D24;text-decoration:underline;">${safeCtaUrl}</a>
                </p>
              </td>
            </tr>
            <tr>
              <td style="padding:18px 32px;background-color:#F2ECE2;border-top:1px solid #E5DDD0;font-size:12px;line-height:1.5;color:#707772;">
                ${safeFooterNote}
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}
