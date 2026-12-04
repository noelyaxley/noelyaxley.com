import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  redirects: async () => [
    {
      source: "/studio",
      destination: "/",
      permanent: true,
    },
    ...["/", "/start", "/work/:path*", "/services/:path*", "/about"].map((source) => ({
      source,
      has: [{ type: "host" as const, value: "www\\.noelyaxley\\.com" }],
      destination: `https://noelyaxley.com${source}`,
      permanent: true,
    })),
  ],
  headers: async () => [
    {
      source: "/(.*)",
      headers: [
        {
          key: "Permissions-Policy",
          value:
            "camera=(), microphone=(), geolocation=(), interest-cohort=()",
        },
        {
          key: "Referrer-Policy",
          value: "strict-origin-when-cross-origin",
        },
        {
          key: "X-Content-Type-Options",
          value: "nosniff",
        },
      ],
    },
    {
      source: "/pay/:path*",
      headers: [
        { key: "Referrer-Policy", value: "no-referrer" },
        { key: "Cache-Control", value: "private, no-store" },
        { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
      ],
    },
  ],
};

export default nextConfig;
