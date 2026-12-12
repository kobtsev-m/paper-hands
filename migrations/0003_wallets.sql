-- Wallets seen in large trades, enriched with CoinGecko's per-wallet PnL so the halls include
-- ordinary traders and losers, not only each token's top 50 earners.
CREATE TABLE IF NOT EXISTS wallets (
  wallet TEXT PRIMARY KEY,
  seen_at INTEGER NOT NULL,
  pnl_at INTEGER,
  status INTEGER,
  tokens INTEGER,
  realized_pnl_usd REAL,
  unrealized_pnl_usd REAL
);
-- Where a traders row came from: 'top' (token top traders, true balance) or 'wallet' (wallet PnL,
-- balance estimated from bought minus sold). Top-trader data wins when both exist.
ALTER TABLE traders ADD COLUMN source TEXT;
