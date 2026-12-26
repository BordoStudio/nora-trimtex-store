import { isNotice, withoutNotices } from "@/lib/supplier-pictures";
import { getFallbackSpecifications, getProductSummaries, getSeedColours, getSeedFirstVariant, getSeedProductBySlug, type CategoryId, type Product } from "@/data/catalog";
import type { Locale } from "@/lib/i18n";
import { packColours } from "@/lib/catalog-filters";
import { cache } from "react";

type CatalogResponse = {
  data: Array<Omit<Product, "variants"> & { variants?: Product["variants"]; variantColours?: Array<{ id: string; image: string; colours: string }> }>;
  pagination: { page: number; limit: number; total: number; pages: number };
};

export type PriceTier = "retail" | "partner";

const apiPageSize = 1_000;
const apiUrl = process.env.CATALOG_API_URL || process.env.NEXT_PUBLIC_API_URL;

function withoutPricingInternals(product: Product): Product {
  const safeProduct = { ...product };
  delete safeProduct.retailPriceUsd;
  delete safeProduct.partnerPriceUsd;
  return safeProduct;
}

/** "china-20486" → 20486. Early imports carry the short family number of an article that is newer still. */
function supplierNumber(id: string) {
  const number = Number(id.replace(/^\D+/, "")) || 0;
  return id.startsWith("china-") && number < 10_000 ? number + 100_000 : number;
}

function designerPrice(product: Product | undefined) {
  return product?.partnerPriceUsd ?? product?.priceUsd;
}

function resolvePricingSource(apiProduct: Product, localProduct?: Product): Product {
  if (apiProduct.partnerPriceUsd !== undefined) return apiProduct;
  const apiDesignerPrice = apiProduct.priceUsd;
  const localDesignerPrice = designerPrice(localProduct);
  if (apiDesignerPrice !== undefined && (localDesignerPrice === undefined || Math.abs(apiDesignerPrice - localDesignerPrice) > 0.0001)) {
    return { ...apiProduct, partnerPriceUsd: apiDesignerPrice, retailPriceUsd: apiDesignerPrice * 2 };
  }
  return localProduct ?? apiProduct;
}

export async function getCatalogProducts(
  locale: Locale,
  options: { limit?: number; featured?: boolean; search?: string; category?: CategoryId; visibleOnly?: boolean; includePrices?: boolean; includeColours?: boolean; priceTier?: PriceTier } = {},
): Promise<Product[]> {
  const priceTier = options.priceTier || "retail";
  const applyAccountPrice = (product: Product): Product => {
    const safeProduct = withoutPricingInternals(product);
    if (!options.includePrices) return { ...safeProduct, priceUsd: undefined, tradePriceHidden: true };
    const partnerPrice = designerPrice(product);
    const basePrice = priceTier === "partner" ? partnerPrice : partnerPrice === undefined ? undefined : partnerPrice * 2;
    return {
      ...safeProduct,
      priceUsd: basePrice === undefined ? undefined : Number(basePrice.toFixed(2)),
      tradePriceHidden: false,
    };
  };
  // Colours edited in the admin arrive with the product; the rest were read from the photos.
  const withColours = (product: Product, edited: Array<{ id: string; image: string; colours: string }> = []): Product => {
    if (!options.includeColours) return product;
    const own = new Map(edited.map((variant) => [variant.id, variant]));
    const seeded = Object.entries(getSeedColours(product.id)).filter(([id]) => !own.has(id)).map(([id, colours]) => ({ id, image: undefined, colours }));
    const variants = [...seeded, ...edited].map((variant) => ({ id: variant.id, image: variant.image, colours: variant.colours.split(" ").filter(Boolean) }));
    return { ...product, colours: packColours(product, getSeedFirstVariant(product.id), variants) };
  };
  const localSource = (query?: string) => {
    const normalized = query?.trim().toLowerCase();
    return getProductSummaries(locale)
      .filter((product) => !options.category || product.categoryId === options.category)
      .filter((product) => !normalized || `${product.sku} ${product.name}`.toLowerCase().includes(normalized))
      .map((product) => withColours(product));
  };
  if (!apiUrl) {
    const query = options.search?.trim().toLowerCase();
    const products = localSource(query).map(applyAccountPrice);
    return products.slice(0, options.limit);
  }

  const params = new URLSearchParams({ locale, limit: String(Math.min(apiPageSize, options.limit || 100)) });
  if (options.featured) params.set("featured", "true");
  if (options.search) params.set("q", options.search);
  if (options.category) params.set("category", options.category);
  if (options.includePrices) params.set("priceTier", priceTier);

  try {
    const readPage = async (page: number) => {
      if (page > 1) params.set("page", String(page));
      const response = await fetch(`${apiUrl}/api/v1/catalog/products?${params}`, {
        headers: options.includePrices && process.env.INTERNAL_API_KEY ? { "x-internal-api-key": process.env.INTERNAL_API_KEY } : undefined,
        next: { revalidate: 300 },
      });
      if (!response.ok) throw new Error(`Catalog API responded with ${response.status}`);
      return await response.json() as CatalogResponse;
    };
    const { data: listed, pagination } = await readPage(1);
    // the API gives at most a thousand products at a time
    for (let page = 2; page <= pagination.pages && listed.length < (options.limit || 100); page += 1) listed.push(...(await readPage(page)).data);
    const query = options.search?.trim().toLowerCase();
    const localSeedProducts = localSource(query);
    const localProductsById = new Map(localSeedProducts.flatMap((product) => [[product.id, product], [product.slug, product]]));
    const apiProducts = listed.map(({ variantColours, ...product }) => {
      const normalizedProduct = withoutNotices({ ...product, dimensionImage: undefined, technicalImages: undefined, variants: product.variants || [] });
      const localProduct = localProductsById.get(product.id) || localProductsById.get(product.slug);
      const pricingSource = resolvePricingSource(normalizedProduct, localProduct);
      return applyAccountPrice({
        ...withColours(normalizedProduct, variantColours?.filter((variant) => !isNotice(product.id, variant.id))),
        priceUsd: pricingSource.priceUsd,
        partnerPriceUsd: pricingSource.partnerPriceUsd,
        retailPriceUsd: pricingSource.retailPriceUsd,
      });
    });
    if (options.featured) return apiProducts;

    // The database remains the source of truth. Keep the independently
    // curated sample catalogues visible while older database imports are
    // being completed, without replacing or duplicating API products. The
    // local import also preserves the exact product sequence from the
    // original catalogue; database update timestamps must not reshuffle it.
    const localProducts = localSeedProducts.map(applyAccountPrice);
    // A SKU is the product identity across the curated catalogue and China imports.
    // The API wins so a product imported from China can be enriched over time without
    // creating a second card from the legacy local catalogue.
    const normalizeSku = (product: Pick<Product, "sku">) => product.sku.trim().toUpperCase();
    const seenSkus = new Set<string>();
    const apiProductsWithoutDuplicateSkus = apiProducts.filter((product) => {
      const sku = normalizeSku(product);
      if (seenSkus.has(sku)) return false;
      seenSkus.add(sku);
      return true;
    });
    const localProductsWithoutDuplicateSkus = localProducts.filter((product) => {
      const sku = normalizeSku(product);
      if (seenSkus.has(sku)) return false;
      seenSkus.add(sku);
      return true;
    });
    // The supplier's own sequence, by article: a product imported again gets a new id but keeps its place.
    // Articles newer than the saved list stand above it, the latest first, as on the supplier's site.
    const supplierOrder = new Map(localSeedProducts.map((product, index) => [normalizeSku(product), index]));
    const place = (product: Product) => supplierOrder.get(normalizeSku(product)) ?? -(supplierNumber(product.id) + 1);
    const mergedProducts = [...apiProductsWithoutDuplicateSkus, ...localProductsWithoutDuplicateSkus].sort((left, right) => place(left) - place(right));
    return mergedProducts.slice(0, options.limit || 100);
  } catch (error) {
    if (process.env.CATALOG_FALLBACK === "false") throw error;
    const query = options.search?.trim().toLowerCase();
    const products = localSource(query).map(applyAccountPrice);
    return products.slice(0, options.limit);
  }
}

async function loadCatalogProductBySlug(locale: Locale, slug: string, includePrices = false, priceTier: PriceTier = "retail"): Promise<Product | undefined> {
  const accountPrice = (product: Product, edited: Array<{ id: string; colours: string }> = []): Product => {
    const known: Record<string, string> = { ...getSeedColours(product.id), ...Object.fromEntries(edited.map((variant) => [variant.id, variant.colours])) };
    const safeProduct = { ...withoutPricingInternals(product), variants: product.variants.map((variant) => known[variant.id] ? { ...variant, colours: known[variant.id] } : variant) };
    if (!includePrices) return { ...safeProduct, priceUsd: undefined, tradePriceHidden: true };
    const partnerPrice = designerPrice(product);
    const basePrice = priceTier === "partner" ? partnerPrice : partnerPrice === undefined ? undefined : partnerPrice * 2;
    return { ...safeProduct, priceUsd: basePrice === undefined ? undefined : Number(basePrice.toFixed(2)), tradePriceHidden: false };
  };
  if (!apiUrl) {
    const product = getSeedProductBySlug(locale, slug);
    return product ? accountPrice(product) : undefined;
  }
  try {
    const params = new URLSearchParams({ locale });
    if (includePrices) params.set("priceTier", priceTier);
    const response = await fetch(`${apiUrl}/api/v1/catalog/products/${encodeURIComponent(slug)}?${params}`, {
      headers: includePrices && process.env.INTERNAL_API_KEY ? { "x-internal-api-key": process.env.INTERNAL_API_KEY } : undefined,
      next: { revalidate: 300 },
    });
    if (response.status === 404) {
      if (process.env.CATALOG_FALLBACK === "false") return undefined;
      const product = getSeedProductBySlug(locale, slug);
      return product ? accountPrice(product) : undefined;
    }
    if (!response.ok) throw new Error(`Catalog API responded with ${response.status}`);
    const { data: { variantColours, ...data } } = await response.json() as { data: Product & { variantColours?: Array<{ id: string; colours: string }> } };
    const received = withoutNotices({ ...data, variants: data.variants || [] });
    const localProduct = getSeedProductBySlug(locale, slug);
    const specifications = getFallbackSpecifications(received.categoryId, locale);
    const normalizedProduct = { ...received, dimensionImage: localProduct?.dimensionImage, technicalImages: localProduct?.technicalImages, dimensions: received.dimensions || localProduct?.dimensions || specifications.dimensions, composition: received.composition || localProduct?.composition || specifications.composition, variants: received.variants?.length ? received.variants : [{ id: `${received.id}-default`, image: received.image }] };
    const pricingSource = resolvePricingSource(normalizedProduct, localProduct);
    return accountPrice({
      ...normalizedProduct,
      priceUsd: pricingSource.priceUsd,
      partnerPriceUsd: pricingSource.partnerPriceUsd,
      retailPriceUsd: pricingSource.retailPriceUsd,
    }, variantColours);
  } catch (error) {
    if (process.env.CATALOG_FALLBACK === "false") throw error;
    const product = getSeedProductBySlug(locale, slug);
    // The API failed, so nobody knows whether this product exists: an error page, not "no such page".
    if (!product) throw error;
    return accountPrice(product);
  }
}

export const getCatalogProductBySlug = cache(loadCatalogProductBySlug);
