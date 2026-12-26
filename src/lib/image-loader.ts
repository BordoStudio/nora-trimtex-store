const assets = (process.env.NEXT_PUBLIC_ASSETS_URL || "https://assets.noratrim.com").replace(/\/$/, "");
const widths = [200, 640, 1280];

/** Product photos come in three widths from image-worker.mjs; other pictures are served as they are. */
export function sizedImage(src: string, width: number) {
  // The worker exists only in the Cloudflare build: next dev shows the originals.
  const path = src.startsWith(`${assets}/`) ? src.slice(assets.length) : src;
  if (process.env.NODE_ENV !== "production" || !path.startsWith("/products/")) return src;
  return `/img/${widths.find((value) => value >= width) || 1280}${path}`;
}

export default function imageLoader({ src, width }: { src: string; width: number; quality?: number }) {
  return sizedImage(src, width);
}
