/**
 * The supplier's site mixes notices in Chinese with product photos. All 6 069 catalogue pictures were read on 25.12.2026;
 * this is what must not reach a buyer. The files themselves stay in the storage.
 */

/** Flat cards "gold A2, made to order from 10 m, ask your manager" standing in for a colour that was never photographed. */
const noticeVariants: Record<string, string[]> = {
  "china-20454": ["20458", "20460"],
  "china-20462": ["20464", "20466", "20468"],
  "china-20470": ["20472", "20474", "20476"],
  "china-20478": ["20480"],
  "china-20488": ["20490", "20492", "20494"],
};

/** The same cards by content (SHA-256), so that the next import leaves them out. */
export const noticeHashes = new Set<string>([
  "21c9cb8f8d06069ee2da303890cc3835b3e92da73faf8dd96591e86a077c67c5",
  "2ba03753c62b3c55ccf8d8cb746ce061808118b1d1ef91963bc33b08e5534475",
  "6882d93f4029b8f1b190f0c9e7f21e29e4bc8c53c4edc88445b7de66776e098f",
  "7ce3094a635ffdc749a64ecb3a673930903d954ab8eb3f12f8ae6d54596d46d4",
  "8394390d9d73bc0ea17c9b0bf762709e92a9c3568edc463d717f599ef5b6d96b",
]);

/** Pictures with a sale sticker or scraps of characters, and their cleaned copies in public/brand/clean. */
const cleaned: Record<string, string> = {
  "products/variants/513/9439.webp": "wr962-1521.webp",
  "products/dimensions/1284.jpg": "1284.webp",
  "products/technical/1170-dimensions.jpg": "1170.webp",
  "products/technical/1217-dimensions.jpg": "1217.webp",
  "products/technical/1241-dimensions.jpg": "1241.webp",
  "products/technical/1263-dimensions.jpg": "1263.webp",
  "products/technical/1288-dimensions.jpg": "1288.webp",
  "products/technical/1360-dimensions.jpg": "1360.webp",
  "products/technical/1415-dimensions.jpg": "1415.webp",
};

/** Drawings where white patches over the characters wiped out the item itself. The sizes are given in words. */
const spoiltDrawings = ["912-dimensions", "1099-dimensions", "1128-sewing", "1145-dimensions", "1145-sewing", "1146-sewing", "1147-dimensions", "1193-dimensions", "1206-dimensions", "1356-dimensions", "1465-dimensions", "1477-dimensions"];

export const isSpoiltDrawing = (image: string) => spoiltDrawings.some((name) => image.includes(`/technical/${name}.`));

export function cleanPicture(image: string) {
  const start = image.indexOf("products/");
  const copy = start < 0 ? undefined : cleaned[image.slice(start).split("?")[0]];
  return copy ? `/brand/clean/${copy}` : image;
}

export const isNotice = (productId: string, variantId: string) => Boolean(noticeVariants[productId]?.includes(variantId));

/** A product as buyers should see it: no notices among its colours, and the number of colours to match. */
export function withoutNotices<T extends { id: string; image: string; variantCount: number; variants: Array<{ id: string; image: string }> }>(product: T): T {
  const hidden = noticeVariants[product.id]?.length || 0;
  const variants = product.variants.filter((variant) => !isNotice(product.id, variant.id)).map((variant) => ({ ...variant, image: cleanPicture(variant.image) }));
  // lists come without variants, so there the known number is taken off
  const variantCount = product.variants.length > 1 ? variants.length : Math.max(1, product.variantCount - hidden);
  return { ...product, image: cleanPicture(product.image), variants, variantCount: hidden ? variantCount : product.variantCount };
}
