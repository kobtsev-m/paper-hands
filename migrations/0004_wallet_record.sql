-- Whole-record numbers per enriched wallet, on the same basis as My stats (SOL and stablecoins left
-- out), so a visitor is compared with wallets measured the same way.
ALTER TABLE wallets ADD COLUMN wins INTEGER;
ALTER TABLE wallets ADD COLUMN sold INTEGER;
ALTER TABLE wallets ADD COLUMN trades INTEGER;
ALTER TABLE wallets ADD COLUMN record_pnl_usd REAL;
