import "server-only";
import { Resend } from "resend";
import { getEnv } from "@/lib/config/env";

export type SendEmailInput = {
  to: string | string[];
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
};

export type SendEmailResult =
  | { ok: true; id: string }
  | { ok: false; error: string };

export function isEmailConfigured(): boolean {
  return Boolean(getEnv().email.resendApiKey);
}

/**
 * Send a transactional email via Resend. Never throws; returns a discriminated result.
 */
export async function sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
  const emailEnv = getEnv().email;
  if (!emailEnv.resendApiKey) {
    return { ok: false, error: "RESEND_API_KEY no está configurada" };
  }

  try {
    const resend = new Resend(emailEnv.resendApiKey);
    const { data, error } = await resend.emails.send({
      from: emailEnv.from,
      to: input.to,
      subject: input.subject,
      html: input.html,
      text: input.text,
      ...(input.replyTo ? { replyTo: input.replyTo } : {}),
    });

    if (error) {
      const errorMessage = error.message || "Error al enviar correo con Resend";
      console.error("Resend send error:", errorMessage);
      return { ok: false, error: errorMessage };
    }

    return { ok: true, id: data?.id || "" };
  } catch (err) {
    const errorMessage =
      err instanceof Error ? err.message : "Error inesperado al enviar correo";
    console.error("Resend send exception:", errorMessage);
    return { ok: false, error: errorMessage };
  }
}
