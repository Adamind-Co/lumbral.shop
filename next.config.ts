import type { NextConfig } from "next";
import { getEnv } from "./lib/config/env";

const env = getEnv();

const remotePatterns = env.security.imageRemoteHostnames.map((hostname) => ({
  protocol: "https" as const,
  hostname,
  pathname: "/**",
}));

const frameAncestors = env.analytics.umamiOrigin
  ? `frame-ancestors 'self' ${env.analytics.umamiOrigin}`
  : "frame-ancestors 'self'";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=()",
  },
  {
    key: "Content-Security-Policy",
    value: frameAncestors,
  },
  ...(env.nodeEnv === "production"
    ? [
        {
          key: "Strict-Transport-Security",
          value: "max-age=63072000; includeSubDomains; preload",
        },
      ]
    : []),
];

const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
    ];
  },

  images: {
    remotePatterns,
  },

  experimental: {
    serverActions: {
      bodySizeLimit: "6mb",
      ...(env.security.serverActionAllowedOrigins.length > 0
        ? { allowedOrigins: env.security.serverActionAllowedOrigins }
        : {}),
    },
  },

  ...(env.security.allowedDevOrigins.length > 0
    ? { allowedDevOrigins: env.security.allowedDevOrigins }
    : {}),
};

export default nextConfig;
