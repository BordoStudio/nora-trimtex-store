// Entry of the Worker: sized product photos first, everything else goes to the Next.js worker.
//
// /img/<width>/products/… answers with the WebP copy made by scripts/make-image-sizes.py
// (R2 key sized/<width>/<key>.webp) and falls back to the original, so a photo added in the
// admin panel works at once. Cloudflare Images is not used: it charges per variant.
//
// The shop API (server/src) runs in this same Worker. The pages call it with fetch at CATALOG_API_URL,
// an address that exists only here: such calls are answered in place, with the visitor's own address.
import { AsyncLocalStorage } from "node:async_hooks";
import next from "./.open-next/worker.js";
import { handleApi } from "./server/src/worker.ts";

export { DOQueueHandler, DOShardedTagCache, BucketCachePurge } from "./.open-next/worker.js";

const address = /^\/img\/(200|640|1280)\/(products\/.+)$/;

async function photo(request, env, ctx, width, key) {
  const cached = await caches.default.match(request);
  if (cached) return cached;
  const sized = await env.PRODUCT_ASSETS.get(`sized/${width}/${key}.webp`);
  const object = sized || await env.PRODUCT_ASSETS.get(key);
  if (!object) return new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } });
  const response = new Response(object.body, { headers: {
    "content-type": sized ? "image/webp" : object.httpMetadata?.contentType || "image/jpeg",
    "content-length": String(object.size),
    // The original may get its copy later, so it is kept for ten minutes only.
    "cache-control": sized ? "public, max-age=31536000, immutable" : "public, max-age=600",
    "x-content-type-options": "nosniff",
  } });
  if (sized) ctx.waitUntil(caches.default.put(request, response.clone()));
  return response;
}

const visit = new AsyncLocalStorage();
const send = globalThis.fetch;
globalThis.fetch = (input, init) => {
  const visitor = visit.getStore();
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  if (!visitor || !url.startsWith(`${visitor.api}/`)) return send(input, init);
  return handleApi(new Request(input, init), visitor.env, visitor.ip);
};

const worker = {
  async fetch(request, env, ctx) {
    if (request.method === "GET" && env.PRODUCT_ASSETS) {
      const url = new URL(request.url);
      // Open to scripts as well; prices are added only for the storefront's own key.
      if (url.pathname.startsWith("/api/v1/catalog/")) return handleApi(request, env, request.headers.get("cf-connecting-ip") || "unknown");
      const found = url.pathname.match(address);
      let key;
      try { key = found && decodeURIComponent(found[2]); } catch { key = undefined; }
      // Without the query: ?anything must not make a new cache entry.
      if (key) return photo(new Request(url.origin + url.pathname), env, ctx, found[1], key);
    }
    const visitor = { env, ip: request.headers.get("cf-connecting-ip") || "unknown", api: env.CATALOG_API_URL.replace(/\/$/, "") };
    return visit.run(visitor, () => next.fetch(request, env, ctx));
  },
};

export default worker;
