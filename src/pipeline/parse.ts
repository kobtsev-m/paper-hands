/**
 * Turns CoinGecko onchain responses into flat rows.
 * Onchain endpoints use JSON:API ({ data: { attributes } }) and send most numbers as strings,
 * so everything goes through num() and the array lookups accept a few known shapes.
 */

export const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
};

const str = (v: unknown): string | null => (typeof v === "string" && v ? v : null);

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);

/** Finds the list of rows in a CoinGecko onchain response, flattening JSON:API attributes. */
export function rowsOf(json: unknown, keys: string[]): Obj[] {
  const flat = (r: unknown): Obj => {
    if (!isObj(r)) return {};
    return isObj(r.attributes) ? { id: r.id, ...r.attributes } : r;
  };
  if (Array.isArray(json)) return json.map(flat);
  if (!isObj(json)) return [];
  const data = json.data;
  if (Array.isArray(data)) return data.map(flat);
  const attrs = isObj(data) && isObj(data.attributes) ? data.attributes : isObj(data) ? data : json;
  for (const k of keys) {
    const v = attrs[k];
    if (Array.isArray(v)) return v.map(flat);
  }
  return [];
}

export interface TraderRow {
  token: string;
  wallet: string;
  label: string | null;
  wallet_type: string | null;
  realized_pnl_usd: number | null;
  unrealized_pnl_usd: number | null;
  buy_usd: number | null;
  sell_usd: number | null;
  buy_amount: number | null;
  sell_amount: number | null;
  balance: number | null;
  avg_buy_usd: number | null;
  avg_sell_usd: number | null;
  buy_count: number | null;
  sell_count: number | null;
  updated_at: number;
  source?: "top" | "wallet";
}

export function parseTraders(json: unknown, token: string, now: number): TraderRow[] {
  return rowsOf(json, ["traders", "top_traders", "items"])
    .map((r) => ({
      token,
      wallet: str(r.address) ?? str(r.wallet_address) ?? "",
      label: str(r.label) ?? str(r.name),
      wallet_type: str(r.type),
      realized_pnl_usd: num(r.realized_pnl_usd),
      unrealized_pnl_usd: num(r.unrealized_pnl_usd),
      buy_usd: num(r.total_buy_usd),
      sell_usd: num(r.total_sell_usd),
      buy_amount: num(r.total_buy_token_amount),
      sell_amount: num(r.total_sell_token_amount),
      balance: num(r.token_balance),
      avg_buy_usd: num(r.average_buy_price_usd),
      avg_sell_usd: num(r.average_sell_price_usd),
      buy_count: num(r.total_buy_count),
      sell_count: num(r.total_sell_count),
      updated_at: now,
      source: "top" as const,
    }))
    .filter((r) => r.wallet);
}

/**
 * Rows from /onchain/wallets/{wallet}/pnl token_stats, for tokens we track. That endpoint gives no
 * balance, so it is estimated as bought minus sold, and only when CoinGecko reports an open position
 * (a non-zero unrealized PnL). Transfers in or out are not seen, so it stays an estimate.
 */
/** SOL and stablecoins are money, not bets, so they stay out of a wallet's record. */
export const NOT_BETS = new Set<string>([
  "So11111111111111111111111111111111111111112",
  "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB",
]);

export interface WalletRecord {
  rows: TraderRow[];
  tokens: number;
  realized: number | null;
  unrealized: number | null;
  /** Tokens sold at a profit, tokens sold at all, trades, realized PnL: all without SOL and stablecoins. */
  wins: number;
  sold: number;
  trades: number;
  recordPnl: number;
}

export function parseWalletPnl(
  json: unknown,
  wallet: string,
  tracked: Set<string>,
  now: number,
): WalletRecord {
  const attrs =
    (json as { data?: { attributes?: Record<string, unknown> } })?.data?.attributes ?? {};
  const stats = Array.isArray(attrs.token_stats)
    ? (attrs.token_stats as Record<string, unknown>[])
    : [];
  const rows: TraderRow[] = [];
  let wins = 0;
  let sold = 0;
  let trades = 0;
  let recordPnl = 0;
  for (const s of stats) {
    const token = str(s.address);
    if (!token || NOT_BETS.has(token)) continue;
    const realizedHere = num(s.realized_pnl_usd) ?? 0;
    if ((num(s.total_sell_usd) ?? 0) > 0) {
      sold++;
      if (realizedHere > 0) wins++;
    }
    trades += (num(s.total_buy_count) ?? 0) + (num(s.total_sell_count) ?? 0);
    recordPnl += realizedHere;
    if (!tracked.has(token)) continue;
    if (s.network && s.network !== "solana") continue;
    const bought = num(s.total_buy_token_amount);
    const soldAmount = num(s.total_sell_token_amount);
    const unrealized = num(s.unrealized_pnl_usd);
    const open = unrealized != null && unrealized !== 0;
    rows.push({
      token,
      wallet,
      label: null,
      wallet_type: null,
      realized_pnl_usd: num(s.realized_pnl_usd),
      unrealized_pnl_usd: unrealized,
      buy_usd: num(s.total_buy_usd),
      sell_usd: num(s.total_sell_usd),
      buy_amount: bought,
      sell_amount: soldAmount,
      balance: open ? Math.max(0, (bought ?? 0) - (soldAmount ?? 0)) : 0,
      avg_buy_usd: num(s.average_buy_price_usd),
      avg_sell_usd: num(s.average_sell_price_usd),
      buy_count: num(s.total_buy_count),
      sell_count: num(s.total_sell_count),
      updated_at: now,
      source: "wallet",
    });
  }
  return {
    rows,
    tokens: stats.length,
    realized: num(attrs.total_realized_pnl_usd),
    unrealized: num(attrs.total_unrealized_pnl_usd),
    wins,
    sold,
    trades,
    recordPnl,
  };
}

export interface DealRow {
  tx: string;
  token: string;
  wallet: string | null;
  kind: string | null;
  volume_usd: number | null;
  token_amount: number | null;
  price_usd: number | null;
  dex: string | null;
  ts: number | null;
}

/** A trade is a buy of `token` when it is the to_token, a sell when it is the from_token. */
export function parseDeals(json: unknown, token: string): DealRow[] {
  return rowsOf(json, ["trades"])
    .map((r) => {
      const toToken = str(r.to_token_address);
      const isBuy = r.kind === "buy" || toToken === token;
      return {
        tx: str(r.tx_hash) ?? "",
        token,
        wallet: str(r.tx_from_address),
        kind: str(r.kind) ?? (isBuy ? "buy" : "sell"),
        volume_usd: num(r.volume_in_usd),
        token_amount: num(isBuy ? r.to_token_amount : r.from_token_amount),
        price_usd: num(isBuy ? r.price_to_in_usd : r.price_from_in_usd),
        dex: str(r.pool_dex),
        ts: (() => {
          const t = str(r.block_timestamp);
          const ms = t ? Date.parse(t) : Number.NaN;
          return Number.isFinite(ms) ? ms : null;
        })(),
        anomalous: r.is_anomalous === true,
      };
    })
    .filter((r) => r.tx && !r.anomalous)
    .map(({ anomalous: _a, ...r }) => r);
}

export interface TokenMarket {
  symbol: string | null;
  name: string | null;
  image: string | null;
  price_usd: number | null;
  market_cap_usd: number | null;
  fdv_usd: number | null;
  liquidity_usd: number | null;
  volume_24h_usd: number | null;
}

export function parseOnchainToken(json: unknown): TokenMarket | null {
  if (!isObj(json) || !isObj(json.data) || !isObj(json.data.attributes)) return null;
  const a = json.data.attributes;
  const vol = isObj(a.volume_usd) ? a.volume_usd.h24 : null;
  return {
    symbol: str(a.symbol)?.replace(/^\$/, "") ?? null,
    name: str(a.name),
    image: str(a.image_url),
    price_usd: num(a.price_usd),
    market_cap_usd: num(a.market_cap_usd),
    fdv_usd: num(a.fdv_usd),
    liquidity_usd: num(a.total_reserve_in_usd),
    volume_24h_usd: num(vol),
  };
}
