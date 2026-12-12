import "server-only";
import { MINTS } from "@/lib/solana/constants";
import { getDb } from "./db";
import { hall } from "./halls";

export interface ExampleToken {
  address: string;
  symbol: string;
  image: string | null;
}

export interface ExampleWallet {
  wallet: string;
  label: string;
  image: string | null;
}

const USDC: ExampleToken = {
  address: MINTS.USDC,
  symbol: "USDC",
  image: "https://coin-images.coingecko.com/coins/images/6319/large/usdc.png",
};

/** A public Ethereum wallet, so judges can see the EVM side of wallet stats. */
const EVM_EXAMPLE: ExampleWallet = {
  wallet: "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045",
  label: "vitalik.eth",
  image: "https://coin-images.coingecko.com/coins/images/279/large/ethereum.png",
};

/** CoinGecko icons that are near black and vanish on a dark chip: show initials instead. */
export const DARK_ICONS = new Set(["FARTCOIN"]);

/** The biggest tracked tokens by market cap, plus USDC as the calm baseline. */
export async function exampleTokens(limit = 11): Promise<ExampleToken[]> {
  const db = getDb();
  if (!db) return [USDC];
  const { results } = await db
    .prepare(
      `SELECT address, symbol, image FROM tokens
       WHERE enabled = 1 AND symbol IS NOT NULL AND market_cap_usd > 0
       ORDER BY market_cap_usd DESC LIMIT ?`,
    )
    .bind(limit)
    .all<ExampleToken>();
  return [
    USDC,
    ...results
      .filter((t) => t.address !== USDC.address)
      .map((t) => (t.symbol && DARK_ICONS.has(t.symbol.toUpperCase()) ? { ...t, image: null } : t)),
  ];
}

/** The top wallet of each hall, so anyone can try wallet stats without their own wallet. */
export async function exampleWallets(): Promise<ExampleWallet[]> {
  const picks: Array<[Parameters<typeof hall>[0], string]> = [
    ["regret", "Biggest regret"],
    ["joy", "Biggest win"],
    ["bags", "Deepest bag"],
  ];
  const rows = await Promise.all(picks.map(([kind]) => hall(kind, undefined, 15).catch(() => [])));
  const out: ExampleWallet[] = [];
  const tokens = new Set<string>();
  rows.forEach((list, i) => {
    // Top of each hall, but on a token not used yet so the examples differ.
    const row =
      list.find((r) => !tokens.has(r.token) && !out.some((w) => w.wallet === r.wallet)) ?? null;
    if (!row) return;
    tokens.add(row.token);
    out.push({
      wallet: row.wallet,
      label: `${picks[i][1]}${row.symbol ? ` on ${row.symbol}` : ""}`,
      image: row.image,
    });
  });
  return [...out, EVM_EXAMPLE];
}
