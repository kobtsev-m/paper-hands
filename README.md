# Paper Hands

**See who sold too early.** Paper Hands turns real onchain wallets into the stories every trader knows: the bag sold
right before the run, the one held all the way down, and the rare perfect exit. Then it helps you avoid writing your own.

**Live app: [paper-hands.mkobtsev.workers.dev](https://paper-hands.mkobtsev.workers.dev)**

Built for the CoinGecko x Superteam hackathon, Consumer track. All market and wallet data comes from the CoinGecko API,
with mint checks read straight from Solana.

![Halls of Regret on the home page](docs/screenshots/halls.jpg)

## What you can do

- **Walk the halls.** Hall of Regret ranks real wallets that sold a memecoin at a profit while the token later traded
  far higher, by what the same tokens were worth at the all-time high. Hall of Joy shows the biggest wins, Bag holders
  the deepest losses, and Recent deals the fresh large trades. Hover any score to see how it was worked out.
- **Check a token before you buy.** Paste any Solana token and get a plain-language verdict: who can still mint or
  freeze it, how much money sits in its pools, how concentrated the holders are and how far it is from its high.
- **Set a rug alert.** Watch up to 8 tokens you hold. Each one is checked on five live signals.
- **See your own stats.** Paste a Solana or EVM wallet (Ethereum, Base, Arbitrum, BNB Chain, Polygon, Optimism,
  Avalanche) to see wins, losses, win rate and the money left on the table by selling early. Solana wallets are also
  ranked against every trader in the halls.
- **Explore the trader city.** Each token opens a 3D city where every tower is a trader, sized by the trade.
- **Share the pain.** Every hall row, token and wallet has a share card with a preview image for X and chats, a copy
  link and an image download.
- **Connect a wallet.** Phantom, Solflare and Backpack on Solana, plus MetaMask, Rabby and other EVM wallets, to load
  your own stats in one click. Paper Hands only reads your address and never asks you to sign anything.

| Before you buy | A full token check |
| --- | --- |
| ![Before you buy with a quick read on popular tokens](docs/screenshots/before-you-buy.jpg) | ![Token check result for PENGU](docs/screenshots/check-result.jpg) |

| Rug alert | Wallet stats |
| --- | --- |
| ![Rug alert with warning signs right now](docs/screenshots/rug-alert.jpg) | ![Wallets worth a look](docs/screenshots/wallet-board.jpg) |

| Wallet score | Share card |
| --- | --- |
| ![Wallet stats with the paper hands score](docs/screenshots/wallet-stats.jpg) | ![Share card page](docs/screenshots/share-card.jpg) |

![3D trader city on a token page](docs/screenshots/city.jpg)

## How CoinGecko data powers it

- **Onchain top traders** for each token give the wallets, their buys, sells and average prices. These fill all three
  halls.
- **Wallet PnL** gives realized and unrealized profit per token. It drives wallet stats on Solana and EVM chains and
  widens the halls beyond each token's top 50 traders.
- **Coin markets and coin details** give the token list, all-time highs and their dates, and each coin's Solana mint.
- **Onchain token data, info, trades and candles** give price, liquidity, volume, holder concentration, large trades
  and the price charts.
- **Onchain token prices** show what a wallet missed after it sold.

Trade dates on the charts are estimated from each wallet's average buy and sell prices, because the API gives averages
rather than every fill. The app says so wherever a date is shown.

The numbers are real and refreshed every 5 minutes. Nothing is invented or sampled. Wallets show as short addresses,
with a name only when CoinGecko returns a public label.

## Tech, briefly

- Next.js on Cloudflare Workers, with Cloudflare D1 for storage.
- A cron step every 5 minutes pulls one token's traders and trades from CoinGecko and stores them, so pages load fast
  and the API is called on a fixed budget. Live checks call CoinGecko on demand through a short cache.
- Solana `getAccountInfo` reads mint and freeze authority for the token checks.
- Share images are drawn on the Worker with `next/og`. Share pages can add a reaction GIF from KLIPY.
- Every push to `main` deploys through Workers Builds and shows under this repo's Deployments.

Run it locally with Node 22+ and pnpm 10:

```bash
pnpm install
cp .env.example .env.local   # add a CoinGecko key and a Solana RPC URL, plus a KLIPY key for GIFs (optional)
pnpm dev
```

To deploy your own copy:

```bash
pnpm exec wrangler d1 create paper-hands          # put the id in wrangler.jsonc
pnpm exec wrangler d1 migrations apply paper-hands --remote
pnpm exec wrangler secret put COINGECKO_API_KEY
pnpm exec wrangler secret put SOLANA_RPC_URL
pnpm exec wrangler secret put KLIPY_API_KEY       # optional: share cards show no GIF without it
pnpm exec opennextjs-cloudflare build && pnpm exec opennextjs-cloudflare deploy
```

No API keys are committed. Data by [CoinGecko](https://www.coingecko.com).
