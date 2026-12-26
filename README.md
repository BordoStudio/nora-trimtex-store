# Nora TrimTex

Independent four-language catalogue and sample-request platform for decorative fabrics and trimmings. The production application has no runtime dependency on the legacy catalogue.

## Stack

- Next.js 16, React 19, TypeScript and Redux Toolkit
- Shop API (`server/src`) inside the same Cloudflare Worker, without external dependencies
- Cloudflare D1 for products, accounts, carts and orders
- Cloudflare R2 for product media, Cloudflare Email Sending for letters
- English, German, Ukrainian and Russian

## Project layout

```text
src/                   storefront
server/                shop API, D1 schema and tests
public/                 locally owned preview assets
data/catalog.seed.json curated starter catalogue
data/migration/         ignored one-time migration workspace
scripts/                offline import and normalization jobs
deploy/                 R2 gateway
```

## Local development

The storefront can run without an API and uses the complete local catalogue for previews. The macOS launcher always builds and restarts it on port `4000`, then prints a fresh Cloudflare Quick Tunnel URL:

```bash
./build-and-tunnel-mac.sh
```

The full stack, with the API and a local empty D1, runs as the Worker itself:

```bash
npx wrangler d1 migrations apply nora-trimtex --local
pnpm preview:cloudflare
```

## Database

D1 `nora-trimtex`, schema in `server/migrations`. Pages reach the API with `fetch` at `CATALOG_API_URL`, an address that exists only inside the Worker: `image-worker.mjs` answers it in place. `server/src/database.ts` reads and writes D1 records as documents. A new migration is a new file there and `npx wrangler d1 migrations apply nora-trimtex --remote`. D1 can be rolled back in time: `npx wrangler d1 time-travel info nora-trimtex`.

The data was copied from MongoDB on 9 November 2026. Records made there later can still be brought over with `server/scripts/move-from-mongodb.mjs`; it REPLACES people, carts, orders and visits, so new ones made in D1 must be merged first.

## One-time catalogue and image migration

The source importer is an offline ETL job and never ships in the production containers. It checkpoints every catalogue page and every 25 images, so an interrupted transfer resumes safely.

```bash
CHINA_ACCOUNT=... CHINA_PASSWORD=... DOWNLOAD_IMAGES=1 pnpm migration:legacy
pnpm prepare:migration
```

`prepare:migration` produces the complete independent catalogue and local asset set. To publish it, upload every primary and variant image to R2.

R2 credentials are required only for the upload job and must never be exposed to the browser.

## Production deployment

The production topology keeps every component independent from the legacy site:

- Cloudflare Workers + OpenNext: multilingual Next.js storefront and administration UI
- Cloudflare R2: original product and brand images, served through a read-only Worker gateway
- The shop API and its D1 database: part of the same Worker, deployed by the same push to `main`

Build and validate the storefront locally:

```bash
pnpm build:cloudflare
pnpm dry-run:cloudflare
```

### Automatic deployment

Connected on 26.12.2026: every push to `main` goes live on noratrim.com by itself. The builds run in Cloudflare Workers Builds, set up in the dashboard of the account that owns the `nora-trimtex` Worker (Workers & Pages → `nora-trimtex` → Settings → Builds):

| Setting | Value |
| --- | --- |
| Repository | `BordoStudio/nora-trimtex-store` |
| Production branch | `main` |
| Build command | `pnpm build:cloudflare` |
| Deploy command | `npx opennextjs-cloudflare deploy` |
| Root directory | `/` |
| Builds for other branches | off |

No build variables are needed: public addresses come from `wrangler.jsonc` and the code defaults. The API address and secrets stay in the Worker. To roll back, open the Worker's Deployments tab and restore the previous version, or revert the commit.

`public/.assetsignore` prevents the local 1.9 GB product library from being included in the Worker deployment. Product, colour, dimension and technical images resolve through `NEXT_PUBLIC_ASSETS_URL`; local paths remain available only as a development fallback.

The R2 gateway configuration is `deploy/wrangler.assets.jsonc`. It allows public `GET` and `HEAD` only for known asset prefixes, never exposes bucket listing, and accepts uploads only while a temporary deployment token is present. The transfer script uploads bytes unchanged and resumes by comparing file sizes:

```bash
R2_UPLOAD_URL=https://assets-worker.example.workers.dev \
R2_UPLOAD_TOKEN=temporary-token \
node scripts/upload-r2-assets.mjs
```

`INTERNAL_API_KEY` is a secret of the Worker: only calls that carry it get prices. Request limits count each visitor; sign-in, registration and orders are counted in D1.

`keep_vars` keeps variables set in the dashboard or by `--var` on a preview: a variable that matters must be written in `wrangler.jsonc`.

Before connecting the final Cloudflare domain, rebuild with final `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_ASSETS_URL` values so canonical URLs, hreflang, sitemap, structured data and image hosts are correct.

## Accounts and administration

The account button contains sign-in plus separate retail and partner registration forms. Retail accounts become active after email verification. Partner accounts move to `pending_approval` after verification and see partner prices only after an administrator approves them. There is no shared access password or separate login area.

Letters go out through Cloudflare Email Sending (the `EMAIL` binding) from info@noratrim.com. On the free Workers plan they reach only addresses confirmed in Email Routing, that is the owner; so registration works without a code and customers get no letters. With the paid plan set the variable `CUSTOMER_EMAIL` to `true`, and codes and confirmations come back. Owner notifications go to `NOTIFICATION_TO_EMAIL` (default in `server/src/config.ts`). The administrator is an ordinary record in `users` with the role `admin`.

The administration UI is available at `/admin`. Point an `admin` DNS record (for example `admin.example.com`) to the same frontend service; the Next proxy rewrites the subdomain root to `/admin`. Set `AUTH_COOKIE_DOMAIN=.example.com` only when the shop and admin UI use sibling subdomains. The panel lists registered clients, their saved cart, order history and pending partner applications.

## Verification

```bash
pnpm lint
pnpm build
pnpm --dir server typecheck
pnpm --dir server test
```

Set `NEXT_PUBLIC_SITE_URL` to the final domain before the production build so canonical URLs, hreflang, sitemap and structured data use the purchased domain. The current brand name is `Nora TrimTex`.

### Product photo sizes

Pages ask for `/img/<200|640|1280>/products/…`. `image-worker.mjs` answers with the WebP copy from R2 (`sized/<width>/…`) or, if there is none, with the original. After a large import make the missing copies: `python scripts/make-image-sizes.py ~/claude-worktrees/nora-images`. Keep `made.txt` and `sent.txt` in that folder: with them the script handles only new photos (about 10 minutes), without them all of them (about two hours). Cloudflare Images is not connected: it charges above 5000 variants a month.
