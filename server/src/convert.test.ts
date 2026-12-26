import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { Database } from "./database.js";
import { testDatabase } from "./sqlite.js";

test("MongoDB records keep their values in D1", async () => {
  // @ts-expect-error a plain script without types
  const { insert } = await import("../scripts/convert.mjs");
  const plain = new DatabaseSync(":memory:");
  plain.exec(readFileSync(new URL("../migrations/0001_init.sql", import.meta.url), "utf8"));
  const columns = (table: string) => plain.prepare(`PRAGMA table_info(${table})`).all().map((column) => String(column.name));
  const d1 = testDatabase(), db = new Database(d1), now = new Date("2026-12-01T10:00:00.000Z"), lost = new Set<string>();
  const order = { orderNumber: "LTX-1", locale: "ru", customer: { name: "О'Нил; DROP", email: "A@Example.com" }, items: [{ sku: "A'1", quantity: 2 }], pricedSubtotalUsd: 4.5, status: "received", guestId: null, createdAt: now, updatedAt: now };
  await d1.prepare(insert("orders", columns("orders"), { _id: 1, ...order, note: "legacy" }, lost)).run();
  const { guestId: _none, ...expected } = order;
  assert.deepEqual(await db.collection("orders").findOne({ "customer.email": "a@example.com" }), expected);
  await d1.prepare(insert("carts", columns("carts"), { _id: 1, userId: "u", items: [], strange: 1, createdAt: now, updatedAt: now }, lost)).run();
  assert.deepEqual([...lost], ["carts.strange"]);
});
