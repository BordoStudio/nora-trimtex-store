CREATE TABLE categories (
  id         TEXT PRIMARY KEY,
  slug       TEXT NOT NULL UNIQUE,
  names      TEXT NOT NULL,                 -- JSON {en,de,uk,ru}
  sort_order INTEGER NOT NULL DEFAULT 0,
  active     INTEGER NOT NULL DEFAULT 1
);

CREATE INDEX idx_categories_active_sort ON categories (active, sort_order);

CREATE TABLE products (
  id                  TEXT PRIMARY KEY,
  sku                 TEXT NOT NULL,
  slug                TEXT NOT NULL UNIQUE,
  category_id         TEXT NOT NULL,
  status              TEXT NOT NULL DEFAULT 'active',      -- draft | active | archived
  name_en             TEXT NOT NULL DEFAULT '',            -- denormalised from names for LIKE search/listing
  name_de             TEXT NOT NULL DEFAULT '',
  name_uk             TEXT NOT NULL DEFAULT '',
  name_ru             TEXT NOT NULL DEFAULT '',
  names               TEXT NOT NULL,                       -- JSON {en,de,uk,ru} (source of truth)
  descriptions        TEXT,                                -- JSON Partial<{en,de,uk,ru}>
  primary_image_key   TEXT NOT NULL DEFAULT '',
  media               TEXT NOT NULL DEFAULT '[]',          -- JSON [{key,alt,sortOrder}]
  variants            TEXT NOT NULL DEFAULT '[]',          -- JSON [{id,sku?,optionValues,mediaKeys,stock,price?}]
  variant_count       INTEGER NOT NULL DEFAULT 0,
  stock_available     INTEGER,                             -- sum(max(0,available)) over tracked variants; NULL = no tracked variant ("on_request")
  tags                TEXT NOT NULL DEFAULT '[]',          -- JSON string[]
  featured            INTEGER NOT NULL DEFAULT 0,
  is_new              INTEGER NOT NULL DEFAULT 0,
  attributes          TEXT NOT NULL DEFAULT '{}',          -- JSON object
  price_usd           REAL,                                -- legacy partner price (kept = partner_price_usd)
  retail_price_usd    REAL,                                -- partner * 2, rounded to 2 decimals
  partner_price_usd   REAL,
  created_at          TEXT NOT NULL,
  updated_at          TEXT NOT NULL,
  extra               TEXT                                 -- JSON of unmapped Mongo fields
);

CREATE INDEX idx_products_catalog ON products (status, category_id, is_new DESC, updated_at DESC);

CREATE INDEX idx_products_sku_nocase ON products (sku COLLATE NOCASE);

CREATE INDEX idx_products_featured ON products (status, featured);

CREATE TABLE users (
  id                       TEXT PRIMARY KEY,
  email                    TEXT NOT NULL UNIQUE,           -- stored lower-cased
  password_hash            TEXT NOT NULL,                  -- "pbkdf2:<iter>:<salt>:<hash>" or legacy "scrypt:<salt>:<hash>"
  role                     TEXT NOT NULL,                  -- retail | partner | admin
  status                   TEXT NOT NULL,                  -- email_pending | pending_approval | active | rejected | disabled
  first_name               TEXT NOT NULL DEFAULT '',
  last_name                TEXT NOT NULL DEFAULT '',
  phone                    TEXT,
  company                  TEXT,
  country                  TEXT,
  city                     TEXT,
  locale                   TEXT NOT NULL DEFAULT 'en',
  partner_discount_percent REAL NOT NULL DEFAULT 0,
  email_verified_at        TEXT,
  approved_at              TEXT,
  approved_by              TEXT,
  last_login_at            TEXT,
  created_at               TEXT NOT NULL,
  updated_at               TEXT NOT NULL,
  extra                    TEXT
);

CREATE INDEX idx_users_admin_list ON users (status, role, created_at DESC);

CREATE INDEX idx_users_created ON users (created_at DESC);

CREATE TABLE auth_sessions (
  id           TEXT PRIMARY KEY,
  user_id      TEXT NOT NULL,
  token_hash   TEXT NOT NULL UNIQUE,                       -- sha256 hex of the bearer token
  expires_at   TEXT NOT NULL,
  user_agent   TEXT,
  ip_hash      TEXT,
  country_code TEXT,
  region       TEXT,
  city         TEXT,
  referrer     TEXT,
  created_at   TEXT NOT NULL,
  last_seen_at TEXT NOT NULL
);

CREATE INDEX idx_sessions_user_activity ON auth_sessions (user_id, last_seen_at DESC);

CREATE INDEX idx_sessions_expires ON auth_sessions (expires_at);

CREATE INDEX idx_sessions_last_seen ON auth_sessions (last_seen_at DESC);

CREATE TABLE auth_tokens (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL,
  role       TEXT,
  email      TEXT NOT NULL,
  token_hash TEXT NOT NULL,                                -- NOT unique: 6-digit codes can collide across users
  purpose    TEXT NOT NULL,                                -- verify_email | approve_partner
  expires_at TEXT NOT NULL,
  used_at    TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX idx_tokens_lookup ON auth_tokens (token_hash, purpose);

CREATE INDEX idx_tokens_user ON auth_tokens (user_id, purpose);

CREATE INDEX idx_tokens_expires ON auth_tokens (expires_at);

CREATE TABLE carts (
  user_id      TEXT PRIMARY KEY,
  items        TEXT NOT NULL DEFAULT '[]',                 -- JSON array
  country_code TEXT,
  region       TEXT,
  city         TEXT,
  user_agent   TEXT,
  referrer     TEXT,
  last_page    TEXT,
  locale       TEXT,
  ip_hash      TEXT,
  created_at   TEXT NOT NULL,
  updated_at   TEXT NOT NULL
);

CREATE TABLE guest_carts (
  guest_id     TEXT PRIMARY KEY,
  items        TEXT NOT NULL DEFAULT '[]',
  country_code TEXT,
  region       TEXT,
  city         TEXT,
  user_agent   TEXT,
  referrer     TEXT,
  last_page    TEXT,
  locale       TEXT,
  ip_hash      TEXT,
  created_at   TEXT NOT NULL,
  updated_at   TEXT NOT NULL
);

CREATE INDEX idx_guest_carts_updated ON guest_carts (updated_at DESC);

CREATE TABLE guest_sessions (
  id           TEXT PRIMARY KEY,                           -- the guest id
  ip_hash      TEXT,
  country_code TEXT,
  region       TEXT,
  city         TEXT,
  user_agent   TEXT,
  referrer     TEXT,
  landing_page TEXT,
  last_page    TEXT,
  locale       TEXT,
  created_at   TEXT NOT NULL,
  last_seen_at TEXT NOT NULL
);

CREATE INDEX idx_guest_sessions_last_seen ON guest_sessions (last_seen_at DESC);

CREATE TABLE guest_messages (
  id         TEXT PRIMARY KEY,                             -- CHAT-XXXXXXXX
  guest_id   TEXT NOT NULL,
  name       TEXT,
  contact    TEXT NOT NULL,
  message    TEXT NOT NULL,
  page       TEXT,
  locale     TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX idx_guest_messages_guest ON guest_messages (guest_id, created_at DESC);

CREATE TABLE orders (
  order_number          TEXT PRIMARY KEY,                  -- LTX-YYYYMMDD-XXXXXX
  id                    TEXT,                              -- optional legacy `id` field of the Mongo document
  locale                TEXT NOT NULL,
  customer              TEXT NOT NULL,                     -- JSON {name,email,phone,company?,country,city,address,postcode,notes?}
  customer_email        TEXT NOT NULL,                     -- lower-cased copy of customer.email for lookups/grouping
  items                 TEXT NOT NULL,                     -- JSON array of order lines (with server-priced unitPriceUsd)
  priced_subtotal_usd   REAL NOT NULL DEFAULT 0,
  status                TEXT NOT NULL DEFAULT 'received',  -- received | quoted | confirmed | paid | cancelled
  guest_id              TEXT,
  created_at            TEXT NOT NULL,
  updated_at            TEXT NOT NULL,
  extra                 TEXT
);

CREATE INDEX idx_orders_customer ON orders (customer_email, created_at DESC);

CREATE INDEX idx_orders_guest ON orders (guest_id, created_at DESC);

CREATE INDEX idx_orders_created ON orders (created_at DESC);

CREATE TABLE sample_requests (
  request_number TEXT PRIMARY KEY,                         -- SR-YYYYMMDD-XXXXXXXX
  id             TEXT,
  locale         TEXT NOT NULL,
  customer       TEXT NOT NULL,                            -- JSON {name,email,company?,phone?}
  customer_email TEXT NOT NULL,
  items          TEXT NOT NULL,                            -- JSON [{productId,sku,variantId?,quantity}]
  notes          TEXT,
  status         TEXT NOT NULL DEFAULT 'new',              -- new | contacted | quoted | closed
  guest_id       TEXT,
  created_at     TEXT NOT NULL,
  updated_at     TEXT NOT NULL,
  extra          TEXT
);

CREATE INDEX idx_sample_requests_guest ON sample_requests (guest_id, created_at DESC);

CREATE INDEX idx_sample_requests_created ON sample_requests (created_at DESC);

CREATE TABLE connected_accounts (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id        TEXT NOT NULL,
  provider       TEXT NOT NULL,
  provider_email TEXT,
  display_name   TEXT,
  created_at     TEXT NOT NULL,
  extra          TEXT,
  UNIQUE (user_id, provider)
);

CREATE TABLE data_imports (
  id         TEXT PRIMARY KEY,
  applied_at TEXT NOT NULL
);

CREATE TABLE rate_limits (
  key          TEXT PRIMARY KEY,                           -- "<rule>:<client ip>"
  window_start INTEGER NOT NULL,                           -- unix seconds
  count        INTEGER NOT NULL
);

CREATE INDEX idx_rate_limits_window ON rate_limits (window_start);
