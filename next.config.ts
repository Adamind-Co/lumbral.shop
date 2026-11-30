import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Allow cross-origin requests in development mode (e.g., when accessing via Ngrok)
  async headers() {
    return [
      {
        source: "/_next/:path*",
        headers: [
          { key: "Access-Control-Allow-Origin", value: "*" },
          { key: "Access-Control-Allow-Methods", value: "GET,POST,OPTIONS,HEAD" },
          { key: "Access-Control-Allow-Headers", value: "*" },
        ],
      },
      {
        source: "/:path*",
        headers: [
          { key: "Access-Control-Allow-Origin", value: "*" },
          { key: "Access-Control-Allow-Methods", value: "GET,POST,OPTIONS,HEAD" },
          { key: "Access-Control-Allow-Headers", value: "*" },
        ],
      },
    ];
  },

  // Allow images from local filesystem and Supabase Storage
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "*.supabase.co",
        pathname: "/storage/v1/object/public/**",
      },
    ],
  },

  // Experimental features & Server Actions origin configuration for Ngrok / external hosts
  experimental: {
    serverActions: {
      bodySizeLimit: "6mb",
      allowedOrigins: [
        "192.168.80.10"
      ],
    },
  },

  // Allow HMR and static chunks for Ngrok dev tunnel
  allowedDevOrigins: [
    "*.adamind.cloud",
    "*.vercel.app",
    "localhost:3000",
    '192.168.80.10'
  ],
};

export default nextConfig;
