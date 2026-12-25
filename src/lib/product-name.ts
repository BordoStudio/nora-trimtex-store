const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const stems = (value: string) => value.toLowerCase().split(/[^\p{L}]+/u).filter((word) => word.length > 2).map((word) => word.slice(0, 4));

/** "Декоративная лента AG501F" → "Декоративная лента": the article already stands next to the name. */
export function nameWithoutSku(name: string, sku: string) {
  return name.replace(new RegExp(`(^|\\s)${escape(sku)}(?=\\s|$)`, "gi"), " ").replace(/\s+/g, " ").trim();
}

/** The name for a card, or nothing when it only repeats the category printed above it. */
export function cardName(name: string, sku: string, category: string) {
  const plain = nameWithoutSku(name, sku);
  const known = new Set(stems(category));
  return stems(plain).every((stem) => known.has(stem)) ? "" : plain;
}

/** Page title: article first, then what it is. */
export function productTitle(name: string, sku: string) {
  const plain = nameWithoutSku(name, sku);
  return plain ? `${sku} — ${plain}` : sku;
}
