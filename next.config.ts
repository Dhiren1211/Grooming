import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every page is per-user and database-backed, so prerendering buys nothing here.
  // Cache Components / Partial Prefetching stay off until there are public, cacheable pages worth it.
  cacheComponents: false,
  // Load bcryptjs from node_modules at runtime rather than bundling it.
  serverExternalPackages: ["bcryptjs"],
  // Photos (consultation, camera captures, portfolio) are capped at 5 MB in lib/media; leave room for multipart overhead.
  experimental: { serverActions: { bodySizeLimit: "6mb" } },
  // The marketing page is a static page built on the design kit in /public (assets/, home.html).
  async rewrites() {
    return { beforeFiles: [{ source: "/", destination: "/home.html" }], afterFiles: [], fallback: [] };
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
