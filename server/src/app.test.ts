import assert from "node:assert/strict";
import test from "node:test";
import type { AppServices } from "./repositories.js";
import { buildApp } from "./app.js";

const product = {
  id: "p1",
  sku: "TEST-1",
  slug: "test-product",
  categoryId: "fringe",
  status: "active" as const,
  names: { en: "Test fringe", de: "Testfranse", uk: "Тестова бахрома", ru: "Тестовая бахрома" },
  primaryImageKey: "products/test.jpg",
  media: [],
  variants: [],
  variantCount: 2,
  tags: [],
  isNew: true,
  featured: true,
  attributes: {},
  priceUsd: 12,
  partnerPriceUsd: 12,
  retailPriceUsd: 999,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const insertedRequests: unknown[] = [];
const insertedOrders: unknown[] = [];
const insertedOrderPricing: unknown[] = [];
const services: AppServices = {
  databaseHealth: async () => undefined,
  catalog: {
    listProducts: async () => ({ items: [product], total: 1 }),
    findProductBySlug: async () => product,
    listCategories: async () => [{
      id: "fringe",
      slug: "fringes",
      active: true,
      sortOrder: 1,
      names: product.names,
    }],
  },
  sampleRequests: {
    create: async (document) => { insertedRequests.push(document); },
  },
  orders: {
    create: async (document, pricing) => { insertedOrders.push(document); insertedOrderPricing.push(pricing); },
  },
};

test("catalog and sample request API", async () => {
  const app = await buildApp(services);

  const health = await app.inject({ method: "GET", url: "/health" });
  assert.equal(health.statusCode, 200);

  const catalog = await app.inject({ method: "GET", url: "/api/v1/catalog/products?locale=de" });
  assert.equal(catalog.statusCode, 200);
  assert.equal(catalog.json().data[0].name, "Testfranse");
  assert.equal(catalog.json().data[0].priceUsd, undefined);

  const tradeCatalog = await app.inject({ method: "GET", url: "/api/v1/catalog/products?locale=en", headers: { "x-internal-api-key": "test-internal-api-key-000000000000" } });
  assert.equal(tradeCatalog.statusCode, 200);
  assert.equal(tradeCatalog.json().data[0].priceUsd, 24);
  assert.equal(tradeCatalog.json().data[0].retailPriceUsd, 24);
  assert.equal(tradeCatalog.json().data[0].partnerPriceUsd, 12);

  const partnerCatalog = await app.inject({ method: "GET", url: "/api/v1/catalog/products?locale=en&priceTier=partner", headers: { "x-internal-api-key": "test-internal-api-key-000000000000" } });
  assert.equal(partnerCatalog.statusCode, 200);
  assert.equal(partnerCatalog.json().data[0].priceUsd, 12);

  const sampleRequest = await app.inject({
    method: "POST",
    url: "/api/v1/sample-requests",
    payload: {
      locale: "en",
      customer: { name: "Studio Test", email: "studio@example.com" },
      items: [{ productId: "p1", sku: "TEST-1", quantity: 1 }],
    },
  });
  assert.equal(sampleRequest.statusCode, 201);
  assert.equal(insertedRequests.length, 1);

  const order = await app.inject({
    method: "POST",
    url: "/api/v1/orders",
    payload: {
      locale: "en",
      customer: { name: "Studio Test", email: "studio@example.com", phone: "+49 12345", country: "DE", city: "Berlin", address: "Test 1", postcode: "10115" },
      items: [{ productId: "p1", sku: "TEST-1", quantity: 2, unitPriceUsd: 12 }],
    },
  });
  assert.equal(order.statusCode, 201);
  assert.match(order.json().data.id, /^LTX-\d{8}-[A-Z0-9]{6}$/);
  assert.equal(insertedOrders.length, 1);
  assert.deepEqual(insertedOrderPricing[0], { tier: "retail" });

  await app.close();
});

test("request limits count each visitor of the storefront separately", async () => {
  const app = await buildApp(services);
  const key = { "x-internal-api-key": "test-internal-api-key-000000000000" };
  const spend = async (headers: Record<string, string>, url: string) => {
    let last = 0;
    for (let index = 0; index < 125; index += 1) last = (await app.inject({ method: "GET", url, headers })).statusCode;
    return last;
  };
  const catalog = "/api/v1/catalog/products/test-product?locale=en";
  assert.equal(await spend(key, catalog), 200, "the storefront's own catalogue reads are not limited");
  assert.equal(await spend({ ...key, "x-visitor-ip": "10.0.0.1" }, "/health"), 429, "one visitor is still limited");
  assert.equal((await app.inject({ method: "GET", url: "/health", headers: { ...key, "x-visitor-ip": "10.0.0.2" } })).statusCode, 200, "another visitor is not");
  assert.equal(await spend({ "x-visitor-ip": "10.0.0.3" }, catalog), 429, "without the key the limit stays");
  assert.equal((await app.inject({ method: "GET", url: catalog, headers: { "x-visitor-ip": "10.0.0.4" } })).statusCode, 429, "and the visitor address is not trusted");
  await app.close();
});
