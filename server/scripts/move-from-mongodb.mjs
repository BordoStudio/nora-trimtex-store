// Replaces people, carts, orders and visits in D1 with the current ones from MongoDB. MongoDB is only read.
//   MONGODB_URI=… node server/scripts/move-from-mongodb.mjs OUT.sql     (needs `npm i mongodb` in a folder on NODE_PATH's side)
import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { join } from "node:path";
import { collections, insert } from "./convert.mjs";

const { MongoClient } = createRequire(join(process.cwd(), "x.js"))("mongodb");
const schema = new DatabaseSync(":memory:");
schema.exec(readFileSync(new URL("../migrations/0001_init.sql", import.meta.url), "utf8"));
const client = new MongoClient(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 15_000 });
await client.connect();
const names = (await client.db().admin().listDatabases({ nameOnly: true }).catch(() => ({ databases: [] }))).databases.map((item) => item.name);
const db = client.db(process.env.MONGODB_DATABASE || names.find((name) => /^nora/.test(name)) || "nora_trimtex");
const sql = [], lost = new Set();
for (const [collection, table] of Object.entries(collections)) {
  const columns = schema.prepare(`PRAGMA table_info(${table})`).all().map((column) => column.name);
  const documents = await db.collection(collection).find({}).toArray();
  sql.push(`DELETE FROM ${table};`, ...documents.map((document) => insert(table, columns, document, lost)));
  console.log(`${table}: ${documents.length}`);
}
const users = await db.collection("users").countDocuments();
const newest = await db.collection("products").find({}, { projection: { _id: 0, sku: 1, updatedAt: 1 } }).sort({ updatedAt: -1 }).limit(1).toArray();
await client.close();
if (!users) throw new Error("В базе нет пользователей: похоже, это не та база. Ничего не изменено.");
schema.exec(sql.join("\n")); // the same statements must pass on the real schema first
console.log("products changed last:", newest[0]?.updatedAt?.toISOString());
if (lost.size) console.log("fields without a place:", [...lost].join(", "));
writeFileSync(process.argv[2], sql.join("\n") + "\n", { mode: 0o600 });
