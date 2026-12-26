// The shop API inside the storefront's Worker (image-worker.mjs calls it).
import type { Api } from "./http.js";
import { buildApp } from "./app.js";
import { configure } from "./config.js";
import { Database, type D1Database } from "./database.js";
import { createServices } from "./d1-repositories.js";
import { databaseLimiter } from "./limits.js";

type Env = Record<string, unknown> & { DB: D1Database };

let app: Promise<Api> | undefined;
export async function handleApi(request: Request, env: Env, ip: string): Promise<Response> {
  if (!app) {
    configure(env);
    app = buildApp(createServices(new Database(env.DB)), databaseLimiter(env.DB));
  }
  return (await app).handle(request, ip);
}
