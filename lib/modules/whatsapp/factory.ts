import type { WhatsAppGateway } from "./gateway";
import { WahaGateway } from "./waha.gateway";

/**
 * Builds the gateway from the environment, or null when WhatsApp is not
 * configured (local dev without WAHA): callers then skip sending.
 *
 *   WAHA_URL      private URL of the WAHA service (http://waha.railway.internal:3000)
 *   WAHA_API_KEY  WAHA's WHATSAPP_API_KEY; it can use every session
 *   WAHA_SESSION  session for stores without their own (default "default")
 *
 * `storeSession` (Tenant.whatsappSession) decides which number sends.
 */
export function whatsappGatewayFromEnv(
  storeSession: string | null = null,
  env: NodeJS.ProcessEnv = process.env
): WhatsAppGateway | null {
  return wahaFromEnv(storeSession, env);
}

/** WAHA itself, for the superadmin screen that lists sessions. */
export function wahaFromEnv(storeSession: string | null = null, env: NodeJS.ProcessEnv = process.env): WahaGateway | null {
  const baseUrl = env.WAHA_URL?.trim();
  if (!baseUrl) return null;
  return new WahaGateway({
    baseUrl,
    apiKey: env.WAHA_API_KEY?.trim() || undefined,
    session: storeSession?.trim() || platformSession(env),
  });
}

export function platformSession(env: NodeJS.ProcessEnv = process.env): string {
  return env.WAHA_SESSION?.trim() || "default";
}
