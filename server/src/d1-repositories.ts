import type { Database } from "./database.js";
import type { CategoryDocument, OrderDocument, ProductDocument, SampleRequestDocument } from "./domain/types.js";
import type {
  AppServices,
  CatalogRepository,
  ProductListQuery,
  ProductListResult,
  SampleRequestRepository,
  OrderRepository,
} from "./repositories.js";

// The storefront reads the whole list for almost every page, so one Worker instance keeps it for a minute.
const listLifetime = 60_000;

export class D1CatalogRepository implements CatalogRepository {
  private list?: { until: number; items: Promise<ProductDocument[]> };
  constructor(private readonly db: Database) {}

  private active(): Promise<ProductDocument[]> {
    if (!this.list || this.list.until <= Date.now()) {
      const items = this.db.collection<ProductDocument>("products")
        .find({ status: "active" }, { projection: {
          id: 1, sku: 1, slug: 1, categoryId: 1, names: 1, primaryImageKey: 1, variants: 1, variantCount: 1, tags: 1, featured: 1, isNew: 1, priceUsd: 1, partnerPriceUsd: 1,
        } })
        .sort({ isNew: -1, updatedAt: -1 })
        .toArray();
      const list = { until: Date.now() + listLifetime, items };
      this.list = list;
      items.catch(() => { if (this.list === list) this.list = undefined; });
    }
    return this.list.items;
  }

  async listProducts(query: ProductListQuery): Promise<ProductListResult> {
    const search = query.search?.trim().toLowerCase();
    const items = (await this.active()).filter((product) => (!query.category || product.categoryId === query.category)
      && (query.featured === undefined || product.featured === query.featured)
      && (!search || [product.sku, product.names[query.locale], product.names.en, ...product.tags].some((text) => text?.toLowerCase().includes(search))));
    if (query.sort === "sku") items.sort((left, right) => left.sku < right.sku ? -1 : left.sku > right.sku ? 1 : 0);
    const start = (query.page - 1) * query.limit;
    return { items: items.slice(start, start + query.limit), total: items.length };
  }

  async findProductBySlug(slug: string): Promise<ProductDocument | null> {
    return this.db.collection<ProductDocument>("products").findOne({ slug, status: "active" });
  }

  async listCategories(): Promise<CategoryDocument[]> {
    return this.db.collection<CategoryDocument>("categories").find({ active: true }).sort({ sortOrder: 1 }).toArray();
  }
}

export class D1SampleRequestRepository implements SampleRequestRepository {
  constructor(private readonly db: Database) {}

  async create(document: SampleRequestDocument): Promise<void> {
    await this.db.collection<SampleRequestDocument>("sampleRequests").insertOne(document);
  }
}

export class D1OrderRepository implements OrderRepository {
  constructor(private readonly db: Database) {}

  async create(document: OrderDocument, pricing: { tier: "retail" | "partner" } = { tier: "retail" }): Promise<void> {
    const ids = [...new Set(document.items.map((item) => item.productId))];
    const rows = await this.db.collection<ProductDocument>("products")
      .find({ id: { $in: ids }, status: "active" }, { projection: { _id: 0, id: 1, sku: 1, priceUsd: 1, retailPriceUsd: 1, partnerPriceUsd: 1, variants: 1 } })
      .toArray();
    const products = new Map(rows.map((row) => [row.id, {
      sku: row.sku,
      priceUsd: (() => {
        const partnerPrice = row.partnerPriceUsd ?? row.priceUsd;
        const basePrice = pricing.tier === "partner" ? partnerPrice : partnerPrice === undefined ? undefined : partnerPrice * 2;
        return basePrice === undefined ? undefined : Number(basePrice.toFixed(2));
      })(),
      variantIds: new Set(row.variants.map((variant) => variant.id)),
    }]));
    if (products.size !== ids.length || document.items.some((item) => {
      const product = products.get(item.productId);
      return product?.sku !== item.sku || Boolean(item.variantId && !product.variantIds.has(item.variantId));
    })) {
      throw Object.assign(new Error("Order contains an unknown product, SKU or colour variant"), { statusCode: 400 });
    }
    const items = document.items.map((item) => ({
      ...item,
      sku: products.get(item.productId)!.sku,
      unitPriceUsd: products.get(item.productId)!.priceUsd,
    }));
    const pricedSubtotalUsd = items.reduce((sum, item) => sum + (item.unitPriceUsd ?? 0) * item.quantity, 0);
    await this.db.collection<OrderDocument>("orders").insertOne({ ...document, items, pricedSubtotalUsd });
  }
}

export function createServices(db: Database): AppServices {
  return {
    db,
    databaseHealth: async () => { await db.d1.prepare("SELECT 1").bind().all(); },
    catalog: new D1CatalogRepository(db),
    sampleRequests: new D1SampleRequestRepository(db),
    orders: new D1OrderRepository(db),
  };
}
