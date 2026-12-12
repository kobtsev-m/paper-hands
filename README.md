# Paper Hands

Every memecoin trader has a story about the one they sold too early, or held all the way down.
Paper Hands turns real Solana wallets into those stories, then helps you avoid writing your own.

Live demo: https://paper-hands.mkobtsev.workers.dev

## What it does

1. **Hall of Regret.** Paper hands: real wallets that sold a memecoin for a profit while the token went on to trade
   far higher. Each row shows what they got and what the same tokens were worth at the all-time high.
2. **Hall of Joy.** The biggest realized wins on the same tokens.
3. **Bag holders.** Wallets sitting on the deepest combined losses.
4. **Recent deals.** Fresh large buys and sells on the tracked tokens, so the halls feel alive.
5. **Search.** Filter every list by token symbol or name, wallet prefix, or a public wallet label.
6. **Before you buy.** Paste any Solana token and get a plain-language check before you put money in.
7. **Rug alert.** Watch up to 8 tokens while you hold them. Each one is checked on five live signals.
8. **Wallet stats.** Paste any Solana wallet, yours or someone else's, to see its wins, losses, win rate and the
   money it left on the table by selling early, ranked against the wallets in the halls.

Wallets show as short addresses. A name appears only when CoinGecko returns a public label for that address.
All numbers come from live CoinGecko and Solana data. Nothing is invented or sampled.

## How the CoinGecko API is used

| Endpoint | What it gives Paper Hands |
| --- | --- |
| `/coins/markets` (ids, and `category=solana-meme-coins`) | The token universe: price, market cap, 24h change, all-time high and its date |
| `/coins/{id}` | The Solana mint address for each coin (`platforms.solana`) |
| `/onchain/networks/solana/tokens/{address}` | Onchain price, liquidity, 24h volume, FDV and image |
| `/onchain/networks/solana/tokens/{address}/top_traders` | Up to 50 wallets per sort (realized PnL, total bought, total sold) with buys, sells, balance, average prices and labels. This feeds all three halls |
| `/onchain/networks/solana/tokens/{address}/trades` | Recent trades above $1,000 for Recent deals and for buy/sell pressure in Rug alert |
| `/onchain/networks/solana/tokens/{address}/ohlcv` | Drop from the 24h high in Rug alert, and daily candles for the price charts and estimated trade dates |
| `/coins/{id}/market_chart` | Daily price history for the price charts when onchain candles are missing |
| `/onchain/networks/solana/tokens/{address}/info` | Top-10 holder share in Rug alert and Before you buy |
| `/onchain/wallets/{wallet}/pnl` | Realized and unrealized PnL per token: for Wallet stats, and to enrich every wallet seen in a large trade so the halls include ordinary traders, not only each token's top 50 |
| `/onchain/simple/networks/solana/token_price/{addresses}` | Current prices to work out what a wallet missed after selling |

### The regret formulas

- **Regret:** `tokens sold x all-time high - what they sold for`, counted only when the wallet sold at a profit
  (average sell above average buy, positive realized PnL), sold below half the all-time high, and kept less than 5%
  of what it sold. Buying the top and selling low is a bag, not regret, so it shows under Bag holders instead.
- **Joy:** realized PnL, highest first.
- **Bags:** realized + unrealized PnL, lowest first.

Bots and pools are left out of the halls: wallets typed as a pool or program, and wallets with more than 1,500 trades
on a token.

### Precompute, then serve

A Cloudflare cron runs every 5 minutes. Each run does one small step and stores the result in Cloudflare D1,
rewriting only rows that changed so it stays inside D1's free daily write limit:

1. Every 6 hours it refreshes the token universe from `/coins/markets` and resolves new Solana mints.
2. Otherwise it picks the token with the oldest data (at most every 6 hours per token), pulls token info, large
   trades and three top-trader lists, and writes them to D1, plus a price and liquidity snapshot.
3. Then it pulls the per-token PnL of 5 wallets seen in those large trades (new wallets first, refreshed daily).
   That endpoint has no balance, so for these wallets the balance is estimated as bought minus sold.

Pages read from D1, so the halls load fast and the API is called on a fixed budget. Live checks (Before you buy,
Rug alert, Wallet stats) call CoinGecko on demand through a short D1 cache.

## How Solana is used

- **Mint checks:** `getAccountInfo` on the token mint reads whether a mint authority or freeze authority is still
  active. Both are red flags in Before you buy and Rug alert.
- **Wallet data:** every wallet in the halls is a real Solana address with its own page of trades across tokens.
- **Wallet stats:** works on any Solana wallet you paste, compared with the wallets collected for the halls.

## Run it locally

Needs Node 22+ and pnpm 10.

```bash
pnpm install
cp .env.example .env.local   # add your CoinGecko key and a Solana RPC URL
pnpm dev
```

The halls fill from the cron, which runs on Cloudflare after you deploy. Before you buy, Rug alert and Wallet stats
work locally as soon as the key is set.

## Deploy to Cloudflare

```bash
pnpm exec wrangler d1 create paper-hands          # put the id in wrangler.jsonc
pnpm exec wrangler d1 migrations apply paper-hands --remote
pnpm exec wrangler secret put COINGECKO_API_KEY
pnpm exec wrangler secret put SOLANA_RPC_URL
pnpm exec opennextjs-cloudflare build && pnpm exec opennextjs-cloudflare deploy
```

`worker.ts` wraps the Next.js worker and adds the `scheduled` handler for the cron.

## Repo map

```
worker.ts                  Next.js worker plus the cron handler
migrations/                D1 schema
src/pipeline/              cron: CoinGecko client, parsers, storage, one step per tick
src/lib/data/              queries for the halls, live checks, rug alert signals, wallet stats
src/app/                   pages: halls (/), token, wallet, token-check, alerts, me (wallet stats)
```

## Hackathon notes

- Built for the CoinGecko hackathon, December 2026. Data by [CoinGecko](https://www.coingecko.com).
- No API keys are committed. Use `.env.example` as the template.
