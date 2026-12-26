// The shop's records in Cloudflare D1, read and written as documents: camelCase fields, Date values,
// nested objects kept as JSON. Only the operators the API uses are supported; anything else throws.

export type D1Result = { results: Array<Record<string, unknown>>; meta: { changes?: number } };
export type D1Statement = { bind(...values: unknown[]): D1Statement; all(): Promise<D1Result>; run(): Promise<D1Result> };
export type D1Database = { prepare(sql: string): D1Statement };

type Row = Record<string, unknown>;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Filter = Record<string, any>;
type Projection = Record<string, 0 | 1>;
type Update = { $set?: Row; $unset?: Row; $setOnInsert?: Row };

const tables = {
  products: "products", categories: "categories", users: "users", authSessions: "auth_sessions", authTokens: "auth_tokens",
  carts: "carts", guestCarts: "guest_carts", guestSessions: "guest_sessions", guestMessages: "guest_messages",
  orders: "orders", sampleRequests: "sample_requests", connectedAccounts: "connected_accounts",
} as const;
export type CollectionName = keyof typeof tables;

const keys: Partial<Record<CollectionName, string>> = { carts: "user_id", guestCarts: "guest_id", orders: "order_number", sampleRequests: "request_number" };
const json = new Set(["names", "descriptions", "media", "variants", "tags", "attributes", "items", "customer", "extra"]);
const flags = new Set(["active", "featured", "is_new"]);
// Copies kept for the indexes; the document already has the value.
const internal = new Set(["name_en", "name_de", "name_uk", "name_ru", "stock_available", "customer_email", "extra"]);

const snake = (field: string) => {
  if (!/^[a-zA-Z]+$/.test(field)) throw new Error(`Unsupported field: ${field}`);
  return field.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
};
const camel = (column: string) => column.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase());

function toColumn(column: string, value: unknown): string | number | null {
  if (value === undefined || value === null) return null;
  if (value instanceof Date) return value.toISOString();
  if (json.has(column)) return JSON.stringify(value);
  if (typeof value === "boolean") return Number(value);
  if (typeof value === "string" || typeof value === "number") return value;
  throw new Error(`Unsupported value in ${column}`);
}

function toDocument(row: Row): Row {
  const document: Row = {};
  for (const [column, value] of Object.entries(row)) {
    if (value === null || internal.has(column)) continue;
    document[camel(column)] = json.has(column) ? JSON.parse(String(value))
      : flags.has(column) ? Boolean(value)
        : column.endsWith("_at") ? new Date(String(value)) : value;
  }
  return document;
}

/** Values of the copied columns, for the fields being written. */
function derived(name: CollectionName, document: Row): Row {
  if (name === "orders" || name === "sampleRequests") {
    const customer = document.customer as { email: string } | undefined;
    return customer ? { customer_email: customer.email.toLowerCase() } : {};
  }
  if (name !== "products") return {};
  const names = document.names as Record<string, string> | undefined;
  const variants = document.variants as Array<{ stock?: { tracked?: boolean; available?: number } }> | undefined;
  const tracked = variants?.filter((variant) => variant.stock?.tracked);
  return {
    ...(names ? { name_en: names.en ?? "", name_de: names.de ?? "", name_uk: names.uk ?? "", name_ru: names.ru ?? "" } : {}),
    ...(tracked ? { stock_available: tracked.length ? tracked.reduce((sum, variant) => sum + Math.max(0, variant.stock?.available ?? 0), 0) : null } : {}),
  };
}

const path = (field: string) => field === "customer.email" ? "customer_email" : /^names\.(en|de|uk|ru)$/.test(field) ? `name_${field.slice(6)}` : snake(field);

function where(filter: Filter): { sql: string; values: unknown[]; patterns: Array<Array<[string, RegExp]>> } {
  const parts: string[] = [], values: unknown[] = [], patterns: Array<Array<[string, RegExp]>> = [];
  for (const [field, condition] of Object.entries(filter)) {
    // SQLite ignores letter case only in Latin, so patterns are matched here and not in SQL.
    if (field === "$or") { patterns.push((condition as Filter[]).map((option) => {
      const [name, pattern] = Object.entries(option)[0]!;
      if (!(pattern instanceof RegExp)) throw new Error("$or takes patterns only");
      return [name === "tags" ? "tags" : path(name), pattern];
    })); continue; }
    const column = path(field);
    // A missing value must never widen a query to other people's records.
    if (condition === undefined) throw new Error(`No value for ${field}`);
    if (condition === null || typeof condition !== "object" || condition instanceof Date) { parts.push(`${column} IS ?`); values.push(toColumn(column, condition)); continue; }
    for (const [operator, operand] of Object.entries(condition)) {
      if (operator === "$in") { parts.push(`${column} IN (SELECT value FROM json_each(?))`); values.push(JSON.stringify(operand)); }
      else if (operator === "$gt") { parts.push(`${column} > ?`); values.push(toColumn(column, operand)); }
      else if (operator === "$lt") { parts.push(`${column} < ?`); values.push(toColumn(column, operand)); }
      else if (operator === "$exists") parts.push(`${column} IS ${operand ? "NOT " : ""}NULL`);
      else throw new Error(`Unsupported operator: ${operator}`);
    }
  }
  return { sql: parts.length ? ` WHERE ${parts.join(" AND ")}` : "", values, patterns };
}

function assignments(name: CollectionName, update: Update): { sql: string[]; values: unknown[] } {
  const sql: string[] = [], values: unknown[] = [];
  for (const [field, value] of Object.entries(update.$set ?? {})) {
    // One colour is written into its own place, so a change saved at the same moment is not lost.
    const colour = field.match(/^variants\.(\d+)\.optionValues\.colour$/);
    if (colour) { sql.push(`variants = json_set(variants, '$[${colour[1]}].optionValues.colour', ?)`); values.push(value); continue; }
    const column = snake(field);
    sql.push(`${column} = ?`); values.push(toColumn(column, value));
  }
  for (const [column, value] of Object.entries(derived(name, update.$set ?? {}))) { sql.push(`${column} = ?`); values.push(value); }
  for (const field of Object.keys(update.$unset ?? {})) sql.push(`${snake(field)} = NULL`);
  return { sql, values };
}

/** Several colours in one update: json_set calls on the same column are nested into one. */
function merged(parts: { sql: string[]; values: unknown[] }) {
  const colours = parts.sql.map((sql, index) => ({ sql, index })).filter(({ sql }) => sql.startsWith("variants = json_set("));
  if (colours.length < 2) return parts;
  const placeholders = colours.map(({ sql }) => sql.match(/'(\$\[\d+\][^']*)'/)![1]);
  const rest = parts.sql.filter((sql) => !sql.startsWith("variants = json_set("));
  const taken = new Set(colours.map(({ index }) => index));
  // $unset parts carry no value and always come last, so indexes of values and parts agree before them.
  return {
    sql: [`variants = json_set(variants, ${placeholders.map((place) => `'${place}', ?`).join(", ")})`, ...rest],
    values: [...colours.map(({ index }) => parts.values[index]), ...parts.values.filter((_, index) => !taken.has(index))],
  };
}

class Cursor<T> {
  private order = ""; private from = 0; private count = -1;
  constructor(private readonly db: D1Database, private readonly name: CollectionName, private readonly filter: Filter, private readonly projection: Projection = {}) {}
  sort(fields: Record<string, 1 | -1>) { this.order = ` ORDER BY ${[...Object.entries(fields).map(([field, way]) => `${path(field)}${way < 0 ? " DESC" : ""}`), "rowid"].join(", ")}`; return this; }
  skip(count: number) { this.from = count; return this; }
  limit(count: number) { this.count = count; return this; }

  async toArray(): Promise<T[]> {
    const { sql, values, patterns } = where(this.filter);
    const wanted = Object.entries(this.projection).filter(([field, keep]) => keep && field !== "_id").map(([field]) => snake(field));
    const hidden = Object.entries(this.projection).filter(([field, keep]) => !keep && field !== "_id").map(([field]) => field);
    const columns = wanted.length ? [...new Set([...wanted, ...patterns.flat().map(([column]) => column)])].join(", ") : "*";
    const page = patterns.length ? "" : " LIMIT ? OFFSET ?";
    const { results } = await this.db.prepare(`SELECT ${columns} FROM ${tables[this.name]}${sql}${this.order}${page}`).bind(...values, ...(page ? [this.count, this.from] : [])).all();
    const matching = patterns.length
      ? results.filter((row) => patterns.every((options) => options.some(([column, pattern]) => pattern.test(String(row[column] ?? "")))))
        .slice(this.from, this.count < 0 ? undefined : this.from + this.count)
      : results;
    return matching.map((row) => {
      const document = toDocument(row);
      for (const field of hidden) delete document[field];
      return document as T;
    });
  }
}

export class Collection<T extends object> {
  constructor(private readonly db: D1Database, private readonly name: CollectionName) {}
  private get table() { return tables[this.name]; }
  private get key() { return keys[this.name] ?? "id"; }

  find(filter: Filter = {}, options: { projection?: Projection } = {}) { return new Cursor<T>(this.db, this.name, filter, options.projection); }

  async findOne(filter: Filter, options: { projection?: Projection } = {}): Promise<T | null> {
    return (await this.find(filter, options).limit(1).toArray())[0] ?? null;
  }

  async countDocuments(filter: Filter = {}): Promise<number> {
    const { sql, values, patterns } = where(filter);
    if (patterns.length) return (await this.find(filter).toArray()).length;
    const { results } = await this.db.prepare(`SELECT count(*) AS n FROM ${this.table}${sql}`).bind(...values).all();
    return Number(results[0]?.n ?? 0);
  }

  async insertOne(document: T): Promise<void> {
    const { columns, values } = this.row(document as Row);
    await this.db.prepare(`INSERT INTO ${this.table} (${columns.join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`).bind(...values).run();
  }

  async updateOne(filter: Filter, update: Update, options: { upsert?: boolean } = {}): Promise<{ matchedCount: number }> {
    if (options.upsert) {
      // One statement, so two requests of the same visitor cannot both insert.
      const { columns, values } = this.row({ ...update.$setOnInsert, ...update.$set });
      const set = merged(assignments(this.name, { $set: update.$set }));
      await this.db.prepare(`INSERT INTO ${this.table} (${columns.join(", ")}) VALUES (${columns.map(() => "?").join(", ")}) ON CONFLICT (${this.key}) DO UPDATE SET ${set.sql.join(", ")}`).bind(...values, ...set.values).run();
      return { matchedCount: 1 };
    }
    return { matchedCount: await this.change(filter, update) };
  }

  async updateMany(filter: Filter, update: Update): Promise<{ matchedCount: number; modifiedCount: number }> {
    const count = await this.change(filter, update);
    return { matchedCount: count, modifiedCount: count };
  }

  /** The changed record as it is after the update, or null; the check and the change are one statement. */
  async findOneAndUpdate(filter: Filter, update: Update): Promise<T | null> {
    const condition = this.exact(filter), set = merged(assignments(this.name, update));
    const { results } = await this.db.prepare(`UPDATE ${this.table} SET ${set.sql.join(", ")} WHERE rowid = (SELECT rowid FROM ${this.table}${condition.sql} LIMIT 1) RETURNING *`).bind(...set.values, ...condition.values).all();
    return results[0] ? toDocument(results[0]) as T : null;
  }

  async deleteMany(filter: Filter): Promise<{ deletedCount: number }> {
    const { sql, values } = this.exact(filter);
    const { meta } = await this.db.prepare(`DELETE FROM ${this.table}${sql}`).bind(...values).run();
    return { deletedCount: meta.changes ?? 0 };
  }

  async deleteOne(filter: Filter) { return this.deleteMany(filter); }

  private exact(filter: Filter) {
    const condition = where(filter);
    if (condition.patterns.length) throw new Error("Patterns cannot select records to change");
    return condition;
  }

  private row(document: Row) {
    const fields = Object.entries(document).map(([field, value]) => [snake(field), value] as const)
      .map(([column, value]) => [column, toColumn(column, value)] as const).filter(([, value]) => value !== null);
    const all = [...fields, ...Object.entries(derived(this.name, document))];
    return { columns: all.map(([column]) => column), values: all.map(([, value]) => value) };
  }

  private async change(filter: Filter, update: Update) {
    const condition = this.exact(filter), set = merged(assignments(this.name, update));
    const { meta } = await this.db.prepare(`UPDATE ${this.table} SET ${set.sql.join(", ")}${condition.sql}`).bind(...set.values, ...condition.values).run();
    return meta.changes ?? 0;
  }
}

export class Database {
  constructor(readonly d1: D1Database) {}
  collection<T extends object = Row>(name: CollectionName) { return new Collection<T>(this.d1, name); }
}
