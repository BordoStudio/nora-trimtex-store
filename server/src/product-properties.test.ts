import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import Fastify from "fastify";
import { colourIds, cleanColours } from "./domain/colours.js";
import type { MongoDatabase } from "./mongo.js";
import { adminRoutes } from "./routes/admin.js";
import { catalogRoutes } from "./routes/catalog.js";
import type { CatalogRepository } from "./repositories.js";

const variant = (id: string) => ({ id, optionValues: {} as Record<string, string>, mediaKeys: [`products/${id}.webp`], stock: { tracked: false, available: 0 } });
const product = { id: "p1", sku: "MB1", slug: "mb1", categoryId: "tassels-small", status: "active", names: { en: "Tassel", de: "Quaste", uk: "Китиця", ru: "Кисть" }, primaryImageKey: "products/a.webp", variants: [variant("a"), variant("b")], variantCount: 2, isNew: false, attributes: {}, partnerPriceUsd: 5 };

function fakeDatabase(role: string) {
  const updates: Array<Record<string, unknown>> = [];
  const rows: Record<string, unknown> = { authSessions: { userId: "u1" }, users: { id: "u1", role, status: "active", email: "a@example.com", firstName: "A", lastName: "B" }, products: product };
  const db = { collection: (name: string) => ({
    findOne: async (filter: { id?: string }) => name === "products" && filter.id !== product.id ? null : rows[name],
    updateOne: async (_filter: unknown, update: { $set: Record<string, unknown> }) => { if (name === "products") updates.push(update.$set); return { matchedCount: 1 }; },
  }) } as unknown as MongoDatabase;
  return { db, updates };
}
const headers = { authorization: "Bearer test" };

test("admin edits type and colours without touching anything else", async () => {
  const { db, updates } = fakeDatabase("admin");
  const app = Fastify();
  await app.register(adminRoutes(db));
  const before = await app.inject({ method: "GET", url: "/api/v1/admin/products/p1/properties", headers });
  assert.equal(before.statusCode, 200);
  assert.deepEqual(before.json().data.variants.map((item: { colours: string | null }) => item.colours), [null, null]);
  const saved = await app.inject({ method: "PATCH", url: "/api/v1/admin/products/p1/properties", headers, payload: { categoryId: "tassels-large", variants: [{ id: "b", colours: "milk nonsense gold milk" }, { id: "unknown", colours: "red" }] } });
  assert.equal(saved.statusCode, 200);
  assert.deepEqual(updates, [{ categoryId: "tassels-large", "variants.1.optionValues.colour": "milk gold" }]);
  assert.equal((await app.inject({ method: "PATCH", url: "/api/v1/admin/products/p1/properties", headers, payload: { categoryId: "nope" } })).statusCode, 400);
  assert.equal((await app.inject({ method: "PATCH", url: "/api/v1/admin/products/p2/properties", headers, payload: {} })).statusCode, 404);
  await app.close();
});

test("only an administrator may edit properties", async () => {
  const { db, updates } = fakeDatabase("retail");
  const app = Fastify();
  await app.register(adminRoutes(db));
  assert.equal((await app.inject({ method: "PATCH", url: "/api/v1/admin/products/p1/properties", headers, payload: { categoryId: "home" } })).statusCode, 403);
  assert.equal((await app.inject({ method: "PATCH", url: "/api/v1/admin/products/p1/properties", payload: { categoryId: "home" } })).statusCode, 401);
  assert.equal(updates.length, 0);
  await app.close();
});

test("catalogue lists only the colours set by hand", async () => {
  const edited = { ...product, variants: [variant("a"), { ...variant("b"), optionValues: { colour: "milk" } }] };
  const app = Fastify();
  await app.register(catalogRoutes({ listProducts: async () => ({ items: [edited], total: 1 }) } as unknown as CatalogRepository));
  const [item] = (await app.inject({ method: "GET", url: "/api/v1/catalog/products" })).json().data;
  assert.deepEqual(item.variantColours.map((entry: { id: string; colours: string }) => [entry.id, entry.colours]), [["b", "milk"]]);
  await app.close();
});

test("the colour list matches the storefront", async () => {
  const source = await readFile(new URL("../../src/lib/product-colour.ts", import.meta.url), "utf8");
  assert.deepEqual([...source.match(/colourIds = \[(.*?)\]/s)![1]!.matchAll(/"(\w+)"/g)].map((match) => match[1]), colourIds);
  assert.equal(cleanColours(undefined), "");
});
