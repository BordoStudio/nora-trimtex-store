import { cookies, headers as requestHeaders } from "next/headers";

export const accountCookieName = "nora-account-session";
const backendUrl = () => process.env.CATALOG_API_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:4001";

export async function accountRequest(path: string, init: RequestInit = {}, withSession = false) {
  const headers = new Headers(init.headers);
  if (init.body !== undefined && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }
  // Lets the API apply its request limits to this visitor instead of to the whole shop.
  const visitor = (await requestHeaders()).get("cf-connecting-ip");
  if (visitor && process.env.INTERNAL_API_KEY) {
    headers.set("x-internal-api-key", process.env.INTERNAL_API_KEY);
    headers.set("x-visitor-ip", visitor);
  }
  if (withSession) {
    const token = (await cookies()).get(accountCookieName)?.value;
    if (token) headers.set("authorization", `Bearer ${token}`);
  }
  return fetch(`${backendUrl()}${path}`, { ...init, headers, cache: "no-store" });
}

export function visitorHeaders(request: Request) {
  const headers = new Headers({ "content-type": "application/json" });
  for (const name of ["x-guest-id", "x-guest-referrer", "x-guest-page", "cf-ipcountry", "cf-region", "cf-ipcity", "cf-connecting-ip", "user-agent", "referer"]) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  return headers;
}

export const accountCookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: 60 * 60 * 24 * 30,
  ...(process.env.AUTH_COOKIE_DOMAIN ? { domain: process.env.AUTH_COOKIE_DOMAIN } : {}),
};

export async function relay(response: Response) {
  const body = await response.text();
  return new Response(body, { status: response.status, headers: { "content-type": response.headers.get("content-type") || "application/json" } });
}
