import type { RoutePlugin } from "../http.js";

export function healthRoutes(databaseHealth: () => Promise<void>): RoutePlugin {
  return async (app) => {
    app.get("/health", async () => ({ status: "ok", service: "nora-trimtex-api" }));

    app.get("/ready", async (_request, reply) => {
      try {
        await databaseHealth();
        return { status: "ready", database: "connected" };
      } catch {
        return reply.code(503).send({ status: "unavailable", database: "disconnected" });
      }
    });
  };
}
