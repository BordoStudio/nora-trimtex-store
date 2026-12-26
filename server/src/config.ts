import type { Mailer } from "./email.js";

type Env = Record<string, unknown>;

const text = (env: Env, name: string) => typeof env[name] === "string" && env[name] ? env[name] as string : undefined;

function read(env: Env) {
  const days = Number(text(env, "AUTH_SESSION_DAYS") ?? 30);
  return {
    ASSETS_PUBLIC_URL: text(env, "NEXT_PUBLIC_ASSETS_URL") ?? "http://localhost:4000",
    INTERNAL_API_KEY: text(env, "INTERNAL_API_KEY"),
    /** Cloudflare's free plan delivers only to the owner's confirmed addresses. "true" once customers can get letters. */
    CUSTOMER_EMAIL: text(env, "CUSTOMER_EMAIL") === "true",
    EMAIL: env.EMAIL as Mailer | undefined,
    NOTIFICATION_FROM_EMAIL: text(env, "NOTIFICATION_FROM_EMAIL") ?? "info@noratrim.com",
    NOTIFICATION_TO_EMAIL: text(env, "NOTIFICATION_TO_EMAIL") ?? "bordostudio.tex@gmail.com",
    NOTIFICATION_COPY_TO_EMAIL: text(env, "NOTIFICATION_COPY_TO_EMAIL") ?? "",
    STOREFRONT_URL: text(env, "NEXT_PUBLIC_SITE_URL") ?? "http://localhost:4000",
    ADMIN_URL: text(env, "ADMIN_URL") ?? "http://localhost:4000/admin",
    AUTH_SESSION_DAYS: Number.isInteger(days) && days >= 1 && days <= 365 ? days : 30,
    PRIVACY_IP_SALT: text(env, "PRIVACY_IP_SALT") ?? "development-only-change-me",
  };
}

export const config = read({});
/** The Worker's variables and secrets exist only inside a request, so they are set by the first one. */
export const configure = (env: Env) => { Object.assign(config, read(env)); };
