// D1 for tests: the same SQL on an in-memory SQLite with the real schema.
import { readFileSync } from "node:fs";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import type { D1Database, D1Result, D1Statement } from "./database.js";

export function testDatabase(): D1Database {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(readFileSync(new URL("../migrations/0001_init.sql", import.meta.url), "utf8"));
  const statement = (sql: string, values: unknown[] = []): D1Statement => {
    const run = async (): Promise<D1Result> => {
      if (values.length > 100) throw new Error("D1 takes 100 parameters at most");
      if (values.includes(undefined)) throw new Error("D1 does not take undefined");
      const results = sqlite.prepare(sql).all(...values as SQLInputValue[]) as Array<Record<string, unknown>>;
      return { results: results.map((row) => ({ ...row })), meta: { changes: Number(sqlite.prepare("SELECT changes() AS n").get()!.n) } };
    };
    return { bind: (...next) => statement(sql, next), all: run, run };
  };
  return { prepare: (sql) => statement(sql) };
}
