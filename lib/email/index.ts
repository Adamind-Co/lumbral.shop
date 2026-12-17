import "server-only";
import { getEnv } from "@/lib/config/env";
import { sendEmail, isEmailConfigured, type SendEmailResult, type SendEmailInput } from "./resend";
import { buildAdminPasswordResetEmail, buildWelcomeEmail } from "./templates";

export { isEmailConfigured, sendEmail, type SendEmailInput, type SendEmailResult };

export async function sendWelcomeEmail(params: {
  to: string;
  name: string;
  businessName?: string | null;
  storefrontSlug?: string | null;
}): Promise<SendEmailResult> {
  const baseUrl = getEnv().appUrl.replace(/\/$/, "");
  const loginUrl = `${baseUrl}/login`;
  const cleanSlug = params.storefrontSlug?.trim();
  const storefrontUrl = cleanSlug ? `${baseUrl}/${cleanSlug}` : null;

  const rendered = buildWelcomeEmail({
    name: params.name,
    email: params.to,
    businessName: params.businessName,
    loginUrl,
    storefrontUrl,
  });

  return sendEmail({
    to: params.to,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
  });
}

export async function sendAdminPasswordResetEmail(params: {
  to: string;
  name: string;
  resetUrl: string;
  expiresMinutes: number;
}): Promise<SendEmailResult> {
  const rendered = buildAdminPasswordResetEmail({
    name: params.name,
    resetUrl: params.resetUrl,
    expiresMinutes: params.expiresMinutes,
  });

  return sendEmail({
    to: params.to,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
  });
}
