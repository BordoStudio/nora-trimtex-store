import assert from "node:assert/strict";
import test from "node:test";
import { buildApp } from "./app.js";
import { hashPassword } from "./auth.js";
import { config } from "./config.js";
import { createServices } from "./d1-repositories.js";
import { Database } from "./database.js";
import { databaseLimiter } from "./limits.js";
import { testDatabase } from "./sqlite.js";

const key = { "x-internal-api-key": "test-internal-api-key-000000000000" };
const names = { en: "Fringe", de: "Franse", uk: "Бахрома", ru: "Бахрома" };
const newProduct = { id: "china-1", sku: "ac1", categoryId: "fringe", names, primaryImageKey: "products/china/1.jpg", partnerPriceUsd: 5.5,
  variants: ["a", "b", "c"].map((id) => ({ id, optionValues: {}, mediaKeys: [`products/china/${id}.jpg`], stock: { tracked: false, available: 0 } })) };
const customer = { name: "Studio Test", phone: "+49 12345", country: "DE", city: "Berlin", address: "Test 1", postcode: "10115" };

async function shop() {
  const d1 = testDatabase(), db = new Database(d1), app = await buildApp(createServices(db), databaseLimiter(d1));
  const letters: Array<{ to: string; subject: string; text: string }> = [];
  config.CUSTOMER_EMAIL = true;
  config.EMAIL = { send: async (message) => { letters.push(message); } };
  const now = new Date();
  await db.collection("users").insertOne({ id: "admin", email: "admin@example.com", passwordHash: await hashPassword("admin-password"), role: "admin", status: "active", firstName: "A", lastName: "B", locale: "ru", partnerDiscountPercent: 0, createdAt: now, updatedAt: now });
  const call = async (method: string, url: string, payload?: unknown, headers: Record<string, string> = {}, ip = "10.0.0.1") => {
    const response = await app.inject({ method, url, payload, headers, ip });
    return { status: response.statusCode, body: response.json() };
  };
  const login = async (email: string, password: string) => {
    const { status, body } = await call("POST", "/api/v1/auth/login", { email, password });
    assert.equal(status, 200, JSON.stringify(body));
    return { authorization: `Bearer ${body.data.token}` };
  };
  return { db, d1, call, login, letters, admin: await login("admin@example.com", "admin-password") };
}

test("a product goes from the admin to the catalogue and into an order", async () => {
  const { call, admin, db, letters } = await shop();
  assert.equal((await call("POST", "/api/v1/admin/products", newProduct)).status, 401);
  const created = await call("POST", "/api/v1/admin/products", newProduct, admin);
  assert.equal(created.status, 201);
  assert.equal((await call("POST", "/api/v1/admin/products", { ...newProduct, id: "x", sku: "AC1" }, admin)).status, 409);

  assert.equal((await call("PATCH", "/api/v1/admin/products/china-1/properties", { categoryId: "cords", variants: [{ id: "a", colours: "gold" }, { id: "c", colours: "red milk" }] }, admin)).status, 200);
  assert.deepEqual((await call("GET", "/api/v1/admin/products/china-1/properties", undefined, admin)).body.data.variants.map((item: { colours: unknown }) => item.colours), ["gold", null, "red milk"]);
  assert.equal((await call("PATCH", "/api/v1/admin/products/china-1/price", { partnerPriceUsd: 7 }, admin)).status, 200);

  const list = await call("GET", "/api/v1/catalog/products?locale=ru&q=БАХР&category=cords", undefined, key);
  assert.equal(list.body.pagination.total, 1);
  assert.equal(list.body.data[0].priceUsd, 14);
  assert.equal(list.body.data[0].variantColours.length, 2);
  assert.equal((await call("GET", "/api/v1/catalog/products?locale=ru")).body.data[0].priceUsd, undefined);
  const slug = created.body.data.slug;
  assert.equal((await call("GET", `/api/v1/catalog/products/${slug}?locale=ru&priceTier=partner`, undefined, key)).body.data.priceUsd, 7);
  assert.equal((await call("GET", "/api/v1/catalog/products/none")).status, 404);
  assert.equal((await call("GET", "/api/v1/admin/products?q=бахрома", undefined, admin)).body.data.total, 1);

  const order = await call("POST", "/api/v1/orders", { locale: "ru", customer: { ...customer, email: "Buyer@Example.com" }, items: [{ productId: "china-1", sku: "AC1", variantId: "b", quantity: 3, unitPriceUsd: 0.01 }] });
  assert.equal(order.status, 201);
  const saved = await db.collection<{ pricedSubtotalUsd: number; createdAt: Date }>("orders").findOne({ "customer.email": "buyer@example.com" });
  assert.equal(saved?.pricedSubtotalUsd, 42, "the price comes from the database and not from the browser");
  assert.ok(saved.createdAt instanceof Date);
  assert.equal((await call("POST", "/api/v1/orders", { locale: "ru", customer: { ...customer, email: "b@example.com" }, items: [{ productId: "china-1", sku: "AC1", variantId: "zzz", quantity: 1 }] })).status, 400);
  assert.equal(letters.length, 2);

  assert.equal((await call("PATCH", "/api/v1/admin/products/china-1/price", { partnerPriceUsd: null }, admin)).status, 200);
  assert.equal((await call("GET", `/api/v1/catalog/products/${slug}`, undefined, key)).body.data.priceUsd, undefined);
  assert.deepEqual((await call("POST", "/api/v1/admin/products/feature", { skus: ["ac1", "none"] }, admin)).body.data, { matched: 1, modified: 1 });
});

test("a designer registers, confirms the email, is approved and sees the account", async () => {
  const { call, login, letters, admin } = await shop();
  const person = { accountType: "partner", email: "Designer@Example.com", password: "test-password-123", firstName: "Test", lastName: "Designer", locale: "de" };
  assert.equal((await call("POST", "/api/v1/auth/register", person)).status, 201);
  assert.equal((await call("POST", "/api/v1/auth/register", person)).status, 409);
  const code = letters.at(-1)!.text.match(/\b\d{6}\b/)![0];
  assert.equal((await call("POST", "/api/v1/auth/verify-email", { email: person.email, code: code === "111111" ? "222222" : "111111" })).status, 400);
  assert.equal((await call("POST", "/api/v1/auth/verify-email", { email: person.email, code })).body.data.status, "pending_approval");
  assert.equal((await call("POST", "/api/v1/auth/verify-email", { email: person.email, code })).status, 400, "a code works once");
  assert.equal((await call("POST", "/api/v1/auth/login", person)).status, 403);
  const token = decodeURIComponent(letters.at(-1)!.text.match(/#token=([^\s]+)/)![1]!);
  assert.equal((await call("POST", "/api/v1/auth/approve-partner", { token })).body.data.status, "active");
  assert.equal((await call("POST", "/api/v1/auth/approve-partner", { token })).status, 400);

  const session = await login(person.email, person.password);
  const me = (await call("GET", "/api/v1/auth/me", undefined, session)).body.data.user;
  assert.equal(me.role, "partner");
  assert.equal("passwordHash" in me, false);
  assert.equal((await call("GET", "/api/v1/admin/users", undefined, session)).status, 403);
  assert.equal((await call("PUT", "/api/v1/cart", { items: [{ id: 1 }, { id: 2 }] }, session)).status, 200);
  assert.equal((await call("PUT", "/api/v1/cart", { items: [{ id: 3 }] }, session)).status, 200);
  assert.deepEqual((await call("GET", "/api/v1/cart", undefined, session)).body.data.items, [{ id: 3 }]);

  const users = (await call("GET", "/api/v1/admin/users?q=design", undefined, admin)).body.data.items;
  assert.equal(users.length, 1);
  assert.equal(users[0].cartItems, 1);
  assert.equal(JSON.stringify(users).includes("scrypt"), false);
  const card = (await call("GET", `/api/v1/admin/users/${me.id}`, undefined, admin)).body.data;
  assert.equal(card.sessions.length, 1);
  assert.equal(/passwordHash|ipHash|tokenHash/.test(JSON.stringify(card)), false);
  assert.equal((await call("GET", "/api/v1/admin/activity", undefined, admin)).body.data.sessions.length, 2);
  assert.equal((await call("PATCH", `/api/v1/admin/users/${me.id}/status`, { action: "disable" }, admin)).body.data.status, "disabled");
  assert.equal((await call("GET", "/api/v1/auth/me", undefined, session)).status, 401);
  assert.equal((await call("DELETE", `/api/v1/admin/users/${me.id}`, undefined, admin)).body.data.deleted, true);
  assert.equal((await call("DELETE", "/api/v1/admin/users/admin", undefined, admin)).status, 400);
  await call("POST", "/api/v1/auth/logout", undefined, admin);
  assert.equal((await call("GET", "/api/v1/auth/me", undefined, admin)).status, 401);
});

test("a guest's cart and question reach the admin", async () => {
  const { call, admin } = await shop();
  const guest = { "x-guest-id": "guest-0123456789abcdef" };
  assert.equal((await call("GET", "/api/v1/cart")).status, 401);
  assert.equal((await call("POST", "/api/v1/guests/session", { page: "/ru", referrer: "https://a.example" }, guest)).status, 202);
  assert.equal((await call("POST", "/api/v1/guests/session", { page: "/ru/catalog" }, guest)).status, 202);
  assert.equal((await call("PUT", "/api/v1/cart", { items: [{ id: 1 }] }, guest)).body.data.anonymous, true);
  assert.equal((await call("POST", "/api/v1/guests/messages", { contact: "a@example.com", message: "Есть ли образцы?" }, guest)).status, 201);
  const [seen] = (await call("GET", "/api/v1/admin/guests", undefined, admin)).body.data.items;
  assert.equal(seen.landingPage, "/ru");
  assert.equal(seen.cart.items.length, 1);
  assert.equal(seen.messages[0].message, "Есть ли образцы?");
  assert.equal("ipHash" in seen, false);
  assert.deepEqual((await call("DELETE", "/api/v1/admin/guests", undefined, admin)).body.data.deleted, { sessions: 1, carts: 1, messages: 1 });
});

test("sign-in attempts are limited for one visitor across all instances", async () => {
  const { call } = await shop();
  const attempt = (ip: string) => call("POST", "/api/v1/auth/login", { email: "admin@example.com", password: "wrong-password" }, {}, ip);
  let last = 0;
  for (let index = 0; index < 11; index += 1) last = (await attempt("10.0.0.9")).status;
  assert.equal(last, 429);
  assert.equal((await attempt("10.0.0.8")).status, 401);
});

test("without letters to customers registration needs no code, and a designer still needs approval", async () => {
  const { call, login, letters } = await shop();
  config.CUSTOMER_EMAIL = false;
  const person = { email: "buyer@example.com", password: "test-password-123", firstName: "Test", lastName: "Buyer", locale: "en" };
  assert.equal((await call("POST", "/api/v1/auth/register", { ...person, accountType: "retail" })).body.data.status, "active");
  assert.equal(letters.length, 0);
  await login(person.email, person.password);
  const designer = { ...person, email: "designer@example.com", accountType: "partner" };
  assert.equal((await call("POST", "/api/v1/auth/register", designer)).body.data.status, "pending_approval");
  assert.equal((await call("POST", "/api/v1/auth/login", designer)).status, 403);
  assert.equal(letters.length, 1);
  assert.equal(letters[0]!.to, config.NOTIFICATION_TO_EMAIL);
  assert.match(letters[0]!.text, /не проверялся/);
  const token = decodeURIComponent(letters[0]!.text.match(/#token=([^\s]+)/)![1]!);
  assert.equal((await call("POST", "/api/v1/auth/approve-partner", { token })).status, 200);
  await login(designer.email, designer.password);
  assert.equal(letters.length, 1, "nothing is sent to the customer");
});
