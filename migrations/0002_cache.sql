-- Short-lived cache of live CoinGecko reads made while a page loads (watchlist checks, My stats).
CREATE TABLE IF NOT EXISTS cache (
  key TEXT PRIMARY KEY,
  ts INTEGER NOT NULL,
  status INTEGER,
  body TEXT
);
