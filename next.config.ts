import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  distDir: process.env.NEXT_DIST_DIR || ".next",
  output: "standalone",
  outputFileTracingExcludes: {
    "*": [
      "./data/**/*.avif",
      "./data/**/*.jpeg",
      "./data/**/*.jpg",
      "./data/**/*.png",
      "./data/**/*.webp",
      "./public/products/**/*",
    ],
  },
  experimental: {
    // Next.js 16 can lose its request workStore when several internal pages
    // are prerendered in parallel. Keep static generation in one worker and
    // let Next retry an individual page before failing the whole build.
    staticGenerationRetryCount: 3,
    staticGenerationMaxConcurrency: 1,
    staticGenerationMinPagesPerWorker: 1000,
  },
  async headers() {
    const languageHeaders = (["ru", "uk", "de", "en"] as const).map((locale) => ({
      source: `/${locale}/:path*`,
      headers: [{ key: "Content-Language", value: locale }],
    }));
    return [...languageHeaders, {
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
      ],
    }];
  },
  images: {
    // Three stored widths, see src/lib/image-loader.ts and image-worker.mjs.
    loader: "custom",
    loaderFile: "./src/lib/image-loader.ts",
    deviceSizes: [640, 1280],
    imageSizes: [200],
  },
};

export default nextConfig;
