import type { WhatsAppGateway } from "./gateway";
import { WahaGateway } from "./waha.gateway";

/**
 * Builds the platform gateway from the environment, or null when WhatsApp is
 * not configured (local dev without WAHA): callers then skip sending.
 *
 *   WAHA_URL      private URL of the WAHA service (http://waha.railway.internal:3000)
 *   WAHA_API_KEY  WAHA's WHATSAPP_API_KEY
 *   WAHA_SESSION  session name (default "default")
 */
export function whatsappGatewayFromEnv(env: NodeJS.ProcessEnv = process.env): WhatsAppGateway | null {
  const baseUrl = env.WAHA_URL?.trim();
  if (!baseUrl) return null;
  return new WahaGateway({
    baseUrl,
    apiKey: env.WAHA_API_KEY?.trim() || undefined,
    session: env.WAHA_SESSION?.trim() || "default",
  });
}
