-- Paper Hands: precomputed CoinGecko onchain data for Solana tokens.
-- Apply with: pnpm wrangler d1 migrations apply paper-hands --remote

CREATE TABLE IF NOT EXISTS tokens (
  address TEXT PRIMARY KEY,
  cg_id TEXT,
  symbol TEXT,
  name TEXT,
  image TEXT,
  price_usd REAL,
  market_cap_usd REAL,
  fdv_usd REAL,
  liquidity_usd REAL,
  volume_24h_usd REAL,
  change_24h_pct REAL,
  ath_usd REAL,
  ath_date TEXT,
  enabled INTEGER NOT NULL DEFAULT 1,
  note TEXT,
  market_at INTEGER,
  traders_at INTEGER,
  deals_at INTEGER
);
CREATE UNIQUE INDEX IF NOT EXISTS tokens_cg_id ON tokens(cg_id);

CREATE TABLE IF NOT EXISTS traders (
  token TEXT NOT NULL,
  wallet TEXT NOT NULL,
  label TEXT,
  wallet_type TEXT,
  realized_pnl_usd REAL,
  unrealized_pnl_usd REAL,
  buy_usd REAL,
  sell_usd REAL,
  buy_amount REAL,
  sell_amount REAL,
  balance REAL,
  avg_buy_usd REAL,
  avg_sell_usd REAL,
  buy_count INTEGER,
  sell_count INTEGER,
  updated_at INTEGER,
  PRIMARY KEY (token, wallet)
);
CREATE INDEX IF NOT EXISTS traders_wallet ON traders(wallet);

CREATE TABLE IF NOT EXISTS deals (
  tx TEXT PRIMARY KEY,
  token TEXT NOT NULL,
  wallet TEXT,
  kind TEXT,
  volume_usd REAL,
  token_amount REAL,
  price_usd REAL,
  dex TEXT,
  ts INTEGER
);
CREATE INDEX IF NOT EXISTS deals_ts ON deals(ts);
CREATE INDEX IF NOT EXISTS deals_wallet ON deals(wallet);

CREATE TABLE IF NOT EXISTS snapshots (
  token TEXT NOT NULL,
  ts INTEGER NOT NULL,
  price_usd REAL,
  liquidity_usd REAL,
  volume_24h_usd REAL,
  top10_pct REAL,
  PRIMARY KEY (token, ts)
);

CREATE TABLE IF NOT EXISTS probes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  path TEXT NOT NULL,
  status INTEGER,
  body TEXT,
  created_at INTEGER,
  done_at INTEGER
);

CREATE TABLE IF NOT EXISTS jobs (
  name TEXT PRIMARY KEY,
  ran_at INTEGER,
  info TEXT
);
