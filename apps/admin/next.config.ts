import type { NextConfig } from "next";
import path from "node:path";

const config: NextConfig = {
  typedRoutes: false,
  reactStrictMode: true,
  poweredByHeader: false,
  transpilePackages: ["@scrub-vibe/shared"],
  turbopack: { root: path.resolve(import.meta.dirname, "../..") },
  outputFileTracingRoot: path.resolve(import.meta.dirname, "../.."),
  experimental: {
    // Vercel restores .next/cache between deployments, and the cached build
    // kept serving an old copy of the shared stylesheet after it changed.
    turbopackFileSystemCacheForBuild: false,
    optimizePackageImports: ["lucide-react"],
    serverActions: { bodySizeLimit: "6mb" },
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "iqufqtjotgpmhhtvlxwf.supabase.co",
        pathname: "/storage/v1/object/public/**",
      },
    ],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
    ];
  },
};
export default config;
