import { Api, type Limiter } from "./http.js";
import { config } from "./config.js";
import { healthRoutes } from "./routes/health.js";
import { catalogRoutes } from "./routes/catalog.js";
import { sampleRequestRoutes } from "./routes/sample-requests.js";
import { orderRoutes } from "./routes/orders.js";
import { authRoutes } from "./routes/auth.js";
import { cartRoutes } from "./routes/cart.js";
import { adminRoutes } from "./routes/admin.js";
import { guestRoutes } from "./routes/guests.js";
import type { AppServices } from "./repositories.js";

export async function buildApp(services: AppServices, limiter?: Limiter) {
  const app = new Api({
    limiter,
    general: { max: 120, timeWindow: "1 minute" },
    // The storefront's own catalogue reads serve every visitor and are not counted.
    unlimited: (request) => Boolean(config.INTERNAL_API_KEY && request.headers["x-internal-api-key"] === config.INTERNAL_API_KEY)
      && request.method === "GET" && request.url.startsWith("/api/v1/catalog/"),
  });
  await app.register(healthRoutes(services.databaseHealth));
  await app.register(catalogRoutes(services.catalog));
  await app.register(sampleRequestRoutes(services.sampleRequests));
  await app.register(orderRoutes(services.orders, services.db));
  if (services.db) {
    await app.register(authRoutes(services.db));
    await app.register(cartRoutes(services.db));
    await app.register(guestRoutes(services.db));
    await app.register(adminRoutes(services.db));
  }
  return app;
}
