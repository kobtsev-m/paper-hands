/**
 * SAMPLE DATA. Hand-written in CoinGecko's response shapes so the UI renders without an API key.
 * Numbers are illustrative, not real market data. Never present them as live in a demo video:
 * the hackathon disqualifies fabricated results. The UI shows a "Sample data" badge whenever these are used.
 */
import { DEMO_RISKY_TOKEN, MINTS } from "@/lib/solana/constants";
import type {
  CoinMarket,
  OnchainSimplePriceResponse,
  OnchainTokenInfoResponse,
  OnchainTokenResponse,
  SimplePriceResponse,
} from "./types";

const daysAgo = (d: number) => new Date(Date.now() - d * 86_400_000).toISOString();

interface SampleToken {
  token: OnchainTokenResponse;
  info: OnchainTokenInfoResponse;
}

function sampleToken(o: {
  address: string;
  name: string;
  symbol: string;
  price: string;
  fdv: string;
  liquidity: string;
  vol24: string;
  change24: string;
  poolAgeDays: number;
  gtScore: number;
  mintAuthority: string | null;
  freezeAuthority: string | null;
  holders: number;
  top10: string;
}): SampleToken {
  return {
    token: {
      data: {
        id: `solana_${o.address}`,
        attributes: {
          address: o.address,
          name: o.name,
          symbol: o.symbol,
          price_usd: o.price,
          fdv_usd: o.fdv,
          total_reserve_in_usd: o.liquidity,
          volume_usd: { h24: o.vol24 },
        },
      },
      included: [
        {
          id: `solana_pool_${o.symbol}`,
          type: "pool",
          attributes: {
            name: `${o.symbol} / SOL`,
            pool_created_at: daysAgo(o.poolAgeDays),
            reserve_in_usd: o.liquidity,
            price_change_percentage: { h1: "0.4", h24: o.change24 },
            transactions: { h24: { buys: 1200, sells: 1100 } },
          },
        },
      ],
    },
    info: {
      data: {
        attributes: {
          address: o.address,
          name: o.name,
          symbol: o.symbol,
          gt_score: o.gtScore,
          mint_authority: o.mintAuthority,
          freeze_authority: o.freezeAuthority,
          holders: {
            count: o.holders,
            distribution_percentage: {
              top_10: o.top10,
              "11_30": "8",
              "31_50": "4",
              rest: String(100 - Number(o.top10) - 12),
            },
          },
        },
      },
    },
  };
}

export const SAMPLE_TOKENS: Record<string, SampleToken> = {
  [MINTS.USDC]: sampleToken({
    address: MINTS.USDC,
    name: "USD Coin",
    symbol: "USDC",
    price: "1.0001",
    fdv: "9000000000",
    liquidity: "180000000",
    vol24: "950000000",
    change24: "0.01",
    poolAgeDays: 900,
    gtScore: 92,
    // Issuer-run stablecoins keep mint and freeze authority on purpose. Good test of nuance.
    mintAuthority: "sample-issuer-mint-authority",
    freezeAuthority: "sample-issuer-freeze-authority",
    holders: 4_100_000,
    top10: "41",
  }),
  [MINTS.BONK]: sampleToken({
    address: MINTS.BONK,
    name: "Bonk",
    symbol: "BONK",
    price: "0.000021",
    fdv: "1700000000",
    liquidity: "14000000",
    vol24: "60000000",
    change24: "-6.2",
    poolAgeDays: 700,
    gtScore: 81,
    mintAuthority: null,
    freezeAuthority: null,
    holders: 950_000,
    top10: "36",
  }),
  [DEMO_RISKY_TOKEN]: sampleToken({
    address: DEMO_RISKY_TOKEN,
    name: "Moon Frog (demo)",
    symbol: "MFROG",
    price: "0.0000042",
    fdv: "420000",
    liquidity: "9500",
    vol24: "310000",
    change24: "+184",
    poolAgeDays: 1,
    gtScore: 18,
    mintAuthority: "sample-creator-wallet",
    freezeAuthority: null,
    holders: 212,
    top10: "78",
  }),
};

export function sampleTokenFor(address: string): SampleToken {
  // Unknown address in sample mode: show the risky demo token, relabelled, so the flow still works.
  return SAMPLE_TOKENS[address] ?? SAMPLE_TOKENS[DEMO_RISKY_TOKEN];
}

const market = (
  id: string,
  symbol: string,
  name: string,
  price: number,
  c24: number,
  c7: number,
): CoinMarket => ({
  id,
  symbol,
  name,
  image: "",
  current_price: price,
  price_change_percentage_24h_in_currency: c24,
  price_change_percentage_7d_in_currency: c7,
});

export const SAMPLE_MARKETS: CoinMarket[] = [
  market("solana", "sol", "Solana", 182.4, 1.8, 9.6),
  market("usd-coin", "usdc", "USDC", 1.0, 0, 0),
  market("jupiter-exchange-solana", "jup", "Jupiter", 0.92, -2.1, -11.4),
  market("bonk", "bonk", "Bonk", 0.000021, -6.2, -8.3),
  market("jito-governance-token", "jto", "Jito", 2.75, 0.6, 3.1),
  market("dogwifcoin", "wif", "dogwifhat", 1.62, 4.4, 21.7),
];

export const SAMPLE_ONCHAIN_PRICES: OnchainSimplePriceResponse = {
  data: { attributes: { token_prices: {}, h24_price_change_percentage: {} } },
};

/** Sample /simple/price for solana + usd-coin against common local currencies. */
export const SAMPLE_FX: SimplePriceResponse = {
  solana: {
    usd: 182.4,
    thb: 6230,
    eur: 172.1,
    rub: 16900,
    kzt: 92800,
    idr: 2950000,
    vnd: 4620000,
    sgd: 244.6,
  },
  "usd-coin": {
    usd: 1,
    thb: 34.15,
    eur: 0.944,
    rub: 92.7,
    kzt: 508.8,
    idr: 16170,
    vnd: 25330,
    sgd: 1.341,
  },
};
