// A small router for Cloudflare Workers. Fastify compiles its schemas with `new Function`, which Workers forbid.

export type Schema = {
  type: "object" | "array" | "string" | "number" | "integer";
  required?: string[]; properties?: Record<string, Schema>; additionalProperties?: boolean;
  items?: Schema; minItems?: number; maxItems?: number;
  enum?: string[]; pattern?: string; format?: "email"; minLength?: number; maxLength?: number; minimum?: number; maximum?: number;
};
export type RateLimit = { max: number; timeWindow: "1 minute" | "10 minutes" | "15 minutes" };
export type RequestTypes = { Querystring?: unknown; Params?: unknown; Body?: unknown };
type Part<T extends RequestTypes, K extends keyof RequestTypes, Default> = undefined extends T[K] ? Default : T[K];

export type ApiRequest<T extends RequestTypes = RequestTypes> = {
  id: string; ip: string; method: string; url: string;
  headers: Record<string, string | undefined>;
  query: Part<T, "Querystring", Record<string, string | undefined>>;
  params: Part<T, "Params", Record<string, string>>;
  body: Part<T, "Body", unknown>;
  log: { error(error: unknown, message?: string): void };
};
/** What helpers need, whatever the route's own types are. */
export type Visitor = Pick<ApiRequest, "headers" | "ip">;
export type Reply = { code(status: number): Reply; send(body: unknown): Sent };
class Sent { constructor(readonly status: number, readonly body: unknown) {} }

type Options = { config?: { rateLimit?: RateLimit }; schema?: { body?: Schema; querystring?: Schema; params?: Schema } };
type Handler<T extends RequestTypes> = (request: ApiRequest<T>, reply: Reply) => Promise<unknown>;
type Route = Options & { method: string; path: string; pattern: RegExp; names: string[]; handler: Handler<RequestTypes> };
/** Counts one more request and says whether it is over the limit. */
export type Limiter = (key: string, limit: RateLimit) => Promise<boolean>;
export type RoutePlugin = (app: Api) => Promise<void> | void;

const bodyLimit = 256 * 1024;
const email = /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i;
export const failure = (statusCode: number, message: string) => Object.assign(new Error(message), { statusCode });

/** Returns the value with unknown fields dropped and numbers read from strings, or throws a 400. */
export function validate(schema: Schema, value: unknown, at = "body"): unknown {
  const wrong = (why: string) => failure(400, `${at} ${why}`);
  if (schema.type === "object") {
    if (!value || typeof value !== "object" || Array.isArray(value)) throw wrong("must be object");
    const source = value as Record<string, unknown>;
    for (const field of schema.required ?? []) if (source[field] === undefined) throw wrong(`must have ${field}`);
    const result: Record<string, unknown> = schema.additionalProperties === false ? {} : { ...source };
    for (const [field, inner] of Object.entries(schema.properties ?? {})) if (source[field] !== undefined) result[field] = validate(inner, source[field], `${at}/${field}`);
    return result;
  }
  if (schema.type === "array") {
    if (!Array.isArray(value)) throw wrong("must be array");
    if (value.length < (schema.minItems ?? 0) || value.length > (schema.maxItems ?? Infinity)) throw wrong("has a wrong number of items");
    return schema.items ? value.map((item, index) => validate(schema.items!, item, `${at}/${index}`)) : value;
  }
  if (schema.type === "string") {
    const text = value === null ? "" : typeof value === "number" || typeof value === "boolean" ? String(value) : value;
    if (typeof text !== "string") throw wrong("must be string");
    const length = [...text].length;
    if (length < (schema.minLength ?? 0) || length > (schema.maxLength ?? Infinity)) throw wrong("has a wrong length");
    if (schema.enum && !schema.enum.includes(text)) throw wrong("is not an allowed value");
    if (schema.pattern && !new RegExp(schema.pattern).test(text)) throw wrong("has a wrong form");
    if (schema.format === "email" && !email.test(text)) throw wrong("must be an email");
    return text;
  }
  const number = typeof value === "string" && value.trim() ? Number(value) : value;
  if (typeof number !== "number" || !Number.isFinite(number) || (schema.type === "integer" && !Number.isInteger(number))) throw wrong(`must be ${schema.type}`);
  if (number < (schema.minimum ?? -Infinity) || number > (schema.maximum ?? Infinity)) throw wrong("is out of range");
  return number;
}

const windows = { "1 minute": 60, "10 minutes": 600, "15 minutes": 900 } as const;
export const windowSeconds = (limit: RateLimit) => windows[limit.timeWindow];

/** Counts in the memory of one Worker instance: enough against floods, free of database writes. */
export function memoryLimiter(): Limiter {
  const counts = new Map<string, { until: number; count: number }>();
  return async (key, limit) => {
    const now = Date.now();
    if (counts.size > 5_000) for (const [name, entry] of counts) if (entry.until <= now) counts.delete(name);
    const entry = counts.get(key);
    if (!entry || entry.until <= now) { counts.set(key, { until: now + windowSeconds(limit) * 1000, count: 1 }); return false; }
    entry.count += 1;
    return entry.count > limit.max;
  };
}

export class Api {
  private readonly routes: Route[] = [];
  /** `unlimited` requests are not counted by the general limit. */
  constructor(private readonly options: { limiter?: Limiter; general?: RateLimit; unlimited?: (request: ApiRequest) => boolean; quiet?: boolean } = {}) {}

  private readonly memory = memoryLimiter();
  async register(plugin: RoutePlugin) { await plugin(this); }

  private add<T extends RequestTypes>(method: string, path: string, first: Options | Handler<T>, second?: Handler<T>) {
    const names = [...path.matchAll(/:(\w+)/g)].map((match) => match[1]!);
    const options = typeof first === "function" ? {} : first;
    this.routes.push({ ...options, method, path, names, pattern: new RegExp(`^${path.replace(/:\w+/g, "([^/]+)")}/?$`), handler: (second ?? first) as unknown as Handler<RequestTypes> });
  }
  get<T extends RequestTypes = RequestTypes>(path: string, first: Options | Handler<T>, second?: Handler<T>) { this.add("GET", path, first, second); }
  post<T extends RequestTypes = RequestTypes>(path: string, first: Options | Handler<T>, second?: Handler<T>) { this.add("POST", path, first, second); }
  put<T extends RequestTypes = RequestTypes>(path: string, first: Options | Handler<T>, second?: Handler<T>) { this.add("PUT", path, first, second); }
  patch<T extends RequestTypes = RequestTypes>(path: string, first: Options | Handler<T>, second?: Handler<T>) { this.add("PATCH", path, first, second); }
  delete<T extends RequestTypes = RequestTypes>(path: string, first: Options | Handler<T>, second?: Handler<T>) { this.add("DELETE", path, first, second); }

  async handle(incoming: Request, ip: string): Promise<Response> {
    const id = crypto.randomUUID();
    const url = new URL(incoming.url);
    const log = { error: (error: unknown, message?: string) => { if (!this.options.quiet) console.error(message ?? "API error", id, incoming.method, url.pathname, error); } };
    const answer = (status: number, body: unknown) => Response.json(body ?? null, { status, headers: { "cache-control": "no-store" } });
    try {
      const method = incoming.method === "HEAD" ? "GET" : incoming.method;
      const route = this.routes.find((item) => item.method === method && item.pattern.test(url.pathname));
      if (!route) return answer(404, { error: "not_found" });
      const values = url.pathname.match(route.pattern)!.slice(1);
      let params: Record<string, string>;
      try { params = Object.fromEntries(route.names.map((name, index) => [name, decodeURIComponent(values[index]!)])); } catch { throw failure(400, "Wrong address"); }
      const request: ApiRequest = {
        id, ip, method, url: url.pathname + url.search, log, params,
        headers: Object.fromEntries(incoming.headers), query: Object.fromEntries(url.searchParams), body: undefined,
      };
      const own = route.config?.rateLimit;
      const over = own ? await (this.options.limiter ?? this.memory)(`${method} ${route.path}:${ip}`, own)
        : this.options.general && !this.options.unlimited?.(request) ? await this.memory(`all:${ip}`, this.options.general) : false;
      if (over) return answer(429, { error: "invalid_request", requestId: id });
      if (method !== "GET") {
        const text = await incoming.text();
        if (text.length > bodyLimit) throw failure(413, "Body is too large");
        try { if (text) request.body = JSON.parse(text); } catch { throw failure(400, "Body is not JSON"); }
      }
      if (route.schema?.params) request.params = validate(route.schema.params, request.params, "params") as Record<string, string>;
      if (route.schema?.querystring) request.query = validate(route.schema.querystring, request.query, "query") as Record<string, string>;
      if (route.schema?.body) request.body = validate(route.schema.body, request.body);
      const reply = (status: number): Reply => ({ code: reply, send: (body) => new Sent(status, body) });
      const result = await route.handler(request, reply(200));
      return result instanceof Sent ? answer(result.status, result.body) : answer(200, result);
    } catch (error) {
      const status = Number((error as { statusCode?: number } | null)?.statusCode) || 500;
      if (status >= 500) log.error(error);
      return answer(status, { error: status >= 500 ? "internal_server_error" : "invalid_request", requestId: id });
    }
  }

  /** For tests: a request without a network. */
  async inject({ method, url, headers = {}, payload, ip = "127.0.0.1" }: { method: string; url: string; headers?: Record<string, string>; payload?: unknown; ip?: string }) {
    const response = await this.handle(new Request(`http://api.test${url}`, { method, headers, ...(payload === undefined ? {} : { body: JSON.stringify(payload) }) }), ip);
    const text = await response.text();
    return { statusCode: response.status, json: () => JSON.parse(text) };
  }
}
