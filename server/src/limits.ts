import type { D1Database } from "./database.js";
import { windowSeconds, type Limiter } from "./http.js";

/** Sign-in, registration and order limits: counted in the database, so they hold across all Worker instances. */
export function databaseLimiter(d1: D1Database): Limiter {
  return async (key, limit) => {
    const now = Math.floor(Date.now() / 1000), oldest = now - windowSeconds(limit);
    const { results } = await d1.prepare(`INSERT INTO rate_limits (key, window_start, count) VALUES (?, ?, 1)
      ON CONFLICT (key) DO UPDATE SET count = CASE WHEN window_start <= ? THEN 1 ELSE count + 1 END, window_start = CASE WHEN window_start <= ? THEN ? ELSE window_start END
      RETURNING count`).bind(key, now, oldest, oldest, now).all();
    if (Math.random() < 0.01) await d1.prepare("DELETE FROM rate_limits WHERE window_start < ?").bind(now - 86_400).run();
    return Number(results[0]?.count) > limit.max;
  };
}
