import type { NextConfig } from "next";
import { getEnv } from "./lib/config/env";

const env = getEnv();

const remotePatterns = env.security.imageRemoteHostnames.map((hostname) => ({
  protocol: "https" as const,
  hostname,
  pathname: "/**",
}));

const corsOrigin =
  env.security.corsAllowedOrigins.length > 0
    ? env.security.corsAllowedOrigins.join(", ")
    : env.nodeEnv === "development"
      ? "*"
      : env.appUrl;

const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        source: "/_next/:path*",
        headers: [
          { key: "Access-Control-Allow-Origin", value: corsOrigin },
          { key: "Access-Control-Allow-Methods", value: "GET,POST,OPTIONS,HEAD" },
          { key: "Access-Control-Allow-Headers", value: "*" },
        ],
      },
      {
        source: "/:path*",
        headers: [
          { key: "Access-Control-Allow-Origin", value: corsOrigin },
          { key: "Access-Control-Allow-Methods", value: "GET,POST,OPTIONS,HEAD" },
          { key: "Access-Control-Allow-Headers", value: "*" },
        ],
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
