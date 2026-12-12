export const MINTS = {
  WSOL: "So11111111111111111111111111111111111111112",
  USDC: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  USDT: "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB",
  JUP: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN",
  BONK: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
  JTO: "jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL",
  WIF: "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm",
} as const;

/** Mint -> CoinGecko coin id, so we can ask /coins/markets for 7d change. */
export const MINT_TO_CG_ID: Record<string, string> = {
  [MINTS.WSOL]: "solana",
  [MINTS.USDC]: "usd-coin",
  [MINTS.JUP]: "jupiter-exchange-solana",
  [MINTS.BONK]: "bonk",
  [MINTS.JTO]: "jito-governance-token",
  [MINTS.WIF]: "dogwifcoin",
};

/** Placeholder addresses used only by the sample-data mode. */
export const DEMO_RISKY_TOKEN = "DemoRiskyMeme1111111111111111111111111111111";
export const DEMO_WALLET = "DemoHodLer11111111111111111111111111111111";

export const BASE58_ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
