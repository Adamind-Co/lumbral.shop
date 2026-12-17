import Script from "next/script";
import { getEnv } from "@/lib/config/env";

/**
 * Loads Umami Analytics (`script.js`) and optional Heatmap recorder (`recorder.js`)
 * when enabled via environment configuration.
 */
export function UmamiScripts() {
  const { analytics } = getEnv();

  if (!analytics.umamiEnabled || !analytics.umamiUrl || !analytics.umamiWebsiteId) {
    return null;
  }

  return (
    <>
      <Script
        id="umami-analytics"
        src={`${analytics.umamiUrl}/script.js`}
        data-website-id={analytics.umamiWebsiteId}
        strategy="afterInteractive"
      />
      {analytics.umamiHeatmapEnabled ? (
        <Script
          id="umami-heatmap"
          src={`${analytics.umamiUrl}/recorder.js`}
          data-website-id={analytics.umamiWebsiteId}
          strategy="afterInteractive"
        />
      ) : null}
    </>
  );
}
