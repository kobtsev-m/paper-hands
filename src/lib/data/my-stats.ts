import "server-only";
import { type PaperScore, paperScore } from "@/lib/analysis/paper-score";
import { MINTS } from "@/lib/solana/constants";
import { type AddressChain, chainOf } from "@/lib/utils/address";
import { num } from "@/pipeline/parse";
import { getDb } from "./db";
import { cgLive } from "./live";

/**
 * My stats: a wallet's own trading record from CoinGecko's wallet PnL endpoint, priced at today's
 * onchain prices, and compared with the example wallets stored by the pipeline.
 */

export interface MyToken {
  /** CoinGecko onchain network id, like solana, eth or base. */
  network: string;
  address: string;
  symbol: string;
  name: string;
  realized: number;
  unrealized: number | null;
  buyUsd: number;
  sellUsd: number;
  sellAmount: number;
  avgBuy: number | null;
  avgSell: number | null;
  priceNow: number | null;
  /** What the tokens they sold are worth today minus what they got. Positive means sold too early. */
  missed: number | null;
}

export interface MyStats {
  wallet: string;
  realized: number;
  unrealized: number;
  tokens: number;
  closed: number;
  wins: number;
  winRate: number | null;
  missed: number;
  /** The paper hands score, null when nothing sold has a price today. */
  paper: PaperScore | null;
  best: MyToken | null;
  worst: MyToken | null;
  rows: MyToken[];
  compare: Compare | null;
  checkedAt: number;
  chain: AddressChain;
  /** Networks CoinGecko found trades on, with their PnL. */
  networks: Array<{ network: string; realized: number; tokens: number }>;
}

export interface Compare {
  wallets: number;
  /** Share of example wallets this wallet beats, 0 to 100. */
  winRateBeats: number | null;
  realizedBeats: number;
}

/** SOL and stablecoins are money, not bets, so they stay out of the record. */
const SKIP = new Set<string>([
  MINTS.WSOL,
  MINTS.USDC,
  "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", // USDT
]);

/** On EVM chains: stablecoins and wrapped gas tokens, matched by symbol. */
const SKIP_SYMBOLS = new Set([
  "USDC",
  "USDT",
  "DAI",
  "USDE",
  "USDS",
  "FDUSD",
  "PYUSD",
  "USDBC",
  "USDC.E",
  "WETH",
  "ETH",
  "WBNB",
  "WPOL",
  "WMATIC",
  "WAVAX",
]);

/**
 * EVM networks asked in one call (CoinGecko needs one VM family per request). If CoinGecko
 * rejects the wider list, the narrower ones are tried.
 */
const EVM_NETWORKS = [
  "eth,base,arbitrum,bsc,polygon_pos,optimism,avax",
  "eth,base,arbitrum",
  "eth",
];

type Json = Record<string, unknown>;

async function pricesNow(network: string, addresses: string[]): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  for (let i = 0; i < addresses.length; i += 30) {
    const chunk = addresses.slice(i, i + 30);
    const r = await cgLive<Json>(
      `/onchain/simple/networks/${network}/token_price/${chunk.join(",")}`,
      5 * 60 * 1000,
    );
    const map = (r.data?.data as Json | undefined)?.attributes as Json | undefined;
    const prices = (map?.token_prices ?? {}) as Record<string, unknown>;
    for (const [k, v] of Object.entries(prices)) {
      const n = num(v);
      if (n !== null) out[k.toLowerCase()] = n;
    }
  }
  return out;
}

/**
 * Compares with enriched wallets from recent large trades, measured on the same basis (CoinGecko
 * wallet PnL, SOL and stablecoins left out). Bots stay out: wallets averaging over 300 trades a token.
 */
async function compare(winRate: number | null, realized: number) {
  const db = getDb();
  if (!db) return null;
  const row = await db
    .prepare(
      `SELECT COUNT(*) AS wallets,
        SUM(CASE WHEN sold > 0 THEN 1 ELSE 0 END) AS rated,
        SUM(CASE WHEN sold > 0 AND wins * 1.0 / sold < ?1 THEN 1 ELSE 0 END) AS win_below,
        SUM(CASE WHEN record_pnl_usd < ?2 THEN 1 ELSE 0 END) AS realized_below
       FROM wallets
       WHERE status = 200 AND record_pnl_usd IS NOT NULL AND trades <= 300 * MAX(tokens, 1)`,
    )
    .bind(winRate ?? -1, realized)
    .first<{ wallets: number; rated: number; win_below: number; realized_below: number }>();
  if (!row?.wallets) return null;
  const share = (n: number, d: number) => Math.round((n / d) * 100);
  return {
    wallets: row.wallets,
    winRateBeats: winRate === null || !row.rated ? null : share(row.win_below, row.rated),
    realizedBeats: share(row.realized_below, row.wallets),
  };
}

export async function myStats(wallet: string): Promise<MyStats | null> {
  const chain = chainOf(wallet);
  if (!chain) return null;
  const tries = chain === "solana" ? ["solana"] : EVM_NETWORKS;
  let r: { data: Json | null; at: number } = { data: null, at: Date.now() };
  for (const networks of tries) {
    r = await cgLive<Json>(
      `/onchain/wallets/${wallet}/pnl?networks=${networks}&per_page=100`,
      10 * 60 * 1000,
    );
    if (r.data) break;
  }
  const attrs = (r.data?.data as Json | undefined)?.attributes as Json | undefined;
  if (!attrs) return null;
  const stats = Array.isArray(attrs.token_stats) ? (attrs.token_stats as Json[]) : [];
  const base = stats
    .filter((s) => typeof s.address === "string")
    .map((s) => ({
      network: String(s.network ?? (chain === "solana" ? "solana" : "eth")),
      address: s.address as string,
      symbol: String(s.symbol ?? "").replace(/^\$/, ""),
      name: String(s.name ?? ""),
      realized: num(s.realized_pnl_usd) ?? 0,
      unrealized: num(s.unrealized_pnl_usd),
      buyUsd: num(s.total_buy_usd) ?? 0,
      sellUsd: num(s.total_sell_usd) ?? 0,
      sellAmount: num(s.total_sell_token_amount) ?? 0,
      avgBuy: num(s.average_buy_price_usd),
      avgSell: num(s.average_sell_price_usd),
    }))
    .filter((b) =>
      chain === "solana" ? !SKIP.has(b.address) : !SKIP_SYMBOLS.has(b.symbol.toUpperCase()),
    );
  const byNetwork = new Map<string, string[]>();
  for (const b of base) {
    if (b.sellAmount <= 0) continue;
    byNetwork.set(b.network, [...(byNetwork.get(b.network) ?? []), b.address]);
  }
  const prices: Record<string, number> = {};
  await Promise.all(
    [...byNetwork].map(async ([network, addrs]) => {
      const p = await pricesNow(network, addrs).catch(() => ({}));
      for (const [k, v] of Object.entries(p)) prices[`${network}:${k}`] = v;
    }),
  );
  const rows: MyToken[] = base.map((b) => {
    const p = prices[`${b.network}:${b.address.toLowerCase()}`] ?? null;
    return {
      ...b,
      priceNow: p,
      missed: p === null || b.sellAmount <= 0 ? null : b.sellAmount * p - b.sellUsd,
    };
  });
  const networks = (Array.isArray(attrs.networks) ? (attrs.networks as Json[]) : [])
    .map((n) => ({
      network: String(n.network ?? ""),
      realized: num(n.realized_pnl_usd) ?? 0,
      tokens: num(n.tokens) ?? 0,
    }))
    .filter((n) => n.network && n.tokens > 0);

  const closed = rows.filter((x) => x.sellUsd > 0);
  const wins = closed.filter((x) => x.realized > 0).length;
  const winRate = closed.length ? wins / closed.length : null;
  const realized = rows.reduce((s, x) => s + x.realized, 0);
  const unrealized = rows.reduce((s, x) => s + (x.unrealized ?? 0), 0);
  const missed = rows.reduce((s, x) => s + Math.max(0, x.missed ?? 0), 0);
  const total = (x: MyToken) => x.realized + (x.unrealized ?? 0);
  const sorted = [...rows].sort((a, b) => total(b) - total(a));

  return {
    wallet,
    realized,
    unrealized,
    tokens: rows.length,
    closed: closed.length,
    wins,
    winRate,
    missed,
    paper: paperScore(closed),
    best: sorted[0] && total(sorted[0]) > 0 ? sorted[0] : null,
    worst: sorted.at(-1) && total(sorted.at(-1) as MyToken) < 0 ? (sorted.at(-1) as MyToken) : null,
    rows: sorted,
    compare: await compare(winRate, realized).catch(() => null),
    checkedAt: r.at,
    chain,
    networks,
  };
}
