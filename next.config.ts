import type { NextConfig } from "next";
import { dirname } from "path";
import { fileURLToPath } from "url";

const nextConfig: NextConfig = {
  // The floating Next.js badge covers Previous on small review screens.
  devIndicators: false,
  turbopack: {
    root: dirname(fileURLToPath(import.meta.url)),
  },
  experimental: {
    optimizePackageImports: ['tailwindcss'],
  },
};

export default nextConfig;
