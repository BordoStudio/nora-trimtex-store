// MongoDB documents → SQL for D1. Used once, for the move; see move-from-mongodb.mjs.
export const collections = {
  users: "users", authSessions: "auth_sessions", authTokens: "auth_tokens", carts: "carts", guestCarts: "guest_carts",
  guestSessions: "guest_sessions", guestMessages: "guest_messages", orders: "orders", sampleRequests: "sample_requests", connectedAccounts: "connected_accounts",
};
const snake = (name) => name.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
const literal = (value) => typeof value === "number" ? String(value) : typeof value === "boolean" ? String(Number(value))
  : `'${(value instanceof Date ? value.toISOString() : typeof value === "object" ? JSON.stringify(value) : String(value)).replaceAll("\u0000", "").replaceAll("'", "''")}'`;

/** `columns`: the table's columns. Fields without a column go to `extra`, or are listed in `lost`. */
export function insert(table, columns, document, lost = new Set()) {
  const row = {}, extra = {};
  for (const [field, value] of Object.entries(document)) {
    if (field === "_id" || value === null || value === undefined) continue;
    const column = snake(field);
    if (columns.includes(column) && !(table === "connected_accounts" && column === "id")) row[column] = value;
    else if (columns.includes("extra")) extra[field] = value; else lost.add(`${table}.${field}`);
  }
  if (Object.keys(extra).length) row.extra = extra;
  if (columns.includes("customer_email")) row.customer_email = String(document.customer?.email ?? "").toLowerCase();
  return `INSERT INTO ${table} (${Object.keys(row).join(", ")}) VALUES (${Object.values(row).map(literal).join(", ")});`;
}
