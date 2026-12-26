import { config } from "../config.js";

export function publicAssetUrl(key: string): string {
  return new URL(key.replace(/^\//, ""), `${config.ASSETS_PUBLIC_URL.replace(/\/$/, "")}/`).href;
}
