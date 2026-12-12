import "server-only";
import { getDb } from "./db";

/**
 * Read side of the pipeline. Every number here is computed from stored CoinGecko responses:
 * top traders per token (realized/unrealized PnL, buy and sell totals) and the token's current price.
 */

export interface HallRow {
  wallet: string;
  label: string | null;
  wallet_type: string | null;
  token: string;
  symbol: string | null;
  name: string | null;
  image: string | null;
  price_usd: number | null;
  buy_usd: number | null;
  sell_usd: number | null;
  buy_amount: number | null;
  sell_amount: number | null;
  balance: number | null;
  avg_buy_usd: number | null;
  avg_sell_usd: number | null;
  realized_pnl_usd: number | null;
  unrealized_pnl_usd: number | null;
  ath_usd: number | null;
  buy_count: number | null;
  sell_count: number | null;
  /** Hall-specific headline number. */
  score: number;
}

export interface DealView {
  tx: string;
  token: string;
  symbol: string | null;
  image: string | null;
  wallet: string | null;
  kind: string | null;
  volume_usd: number | null;
  token_amount: number | null;
  price_usd: number | null;
  price_now: number | null;
  ts: number | null;
  /** Dollar result of the decision at today's price: positive means it was a good call. */
  outcome_usd: number;
  change_pct: number;
}

export type Hall = "regret" | "joy" | "bags";

const BASE = `SELECT t.wallet, t.label, t.wallet_type, t.token, k.symbol, k.name, k.image, k.price_usd,
  t.buy_usd, t.sell_usd, t.buy_amount, t.sell_amount, t.balance, t.avg_buy_usd, t.avg_sell_usd,
  t.realized_pnl_usd, t.unrealized_pnl_usd, k.ath_usd, t.buy_count, t.sell_count`;

/**
 * The halls are about people. Pools and programs stay out, and so do wallets with thousands of
 * trades on one token, which are trading bots, DCA programs or market makers.
 */
export const MAX_HUMAN_TRADES = 1500;
const PEOPLE = `COALESCE(t.wallet_type, '') NOT IN ('pool', 'program', 'contract', 'dex', 'lp')
  AND COALESCE(t.buy_count, 0) + COALESCE(t.sell_count, 0) <= ${MAX_HUMAN_TRADES}`;

function filter(q: string | undefined): { sql: string; args: string[] } {
  const s = q?.trim();
  if (!s) return { sql: "", args: [] };
  return {
    sql: " AND (t.wallet LIKE ? OR t.label LIKE ? OR k.symbol LIKE ? OR k.name LIKE ? OR t.token = ?)",
    args: [`${s}%`, `%${s}%`, `${s.replace(/^\$/, "")}%`, `%${s}%`, s],
  };
}

const HALL_SQL: Record<Hall, string> = {
  // Paper hands: sold out at a profit (average sell above average buy), and the token later or
  // earlier traded far higher. Score is what those same tokens were worth at the all-time high,
  // minus what they got. Losing trades stay out: buying the top and selling low is a bag, not regret.
  regret: `${BASE}, (t.sell_amount * k.ath_usd - t.sell_usd) AS score
    FROM traders t JOIN tokens k ON k.address = t.token
    WHERE k.ath_usd > 0 AND t.sell_amount > 0 AND t.sell_usd > 0 AND t.realized_pnl_usd > 0
      AND t.avg_sell_usd > t.avg_buy_usd AND t.avg_sell_usd < 0.5 * k.ath_usd
      AND COALESCE(t.balance, 0) < 0.05 * t.sell_amount AND ${PEOPLE} {F}
    ORDER BY score DESC LIMIT ?`,
  // Biggest realized profits.
  joy: `${BASE}, t.realized_pnl_usd AS score
    FROM traders t JOIN tokens k ON k.address = t.token
    WHERE t.realized_pnl_usd > 0 AND ${PEOPLE} {F}
    ORDER BY score DESC LIMIT ?`,
  // Biggest total losses, realized plus what is still underwater.
  bags: `${BASE}, (COALESCE(t.realized_pnl_usd, 0) + COALESCE(t.unrealized_pnl_usd, 0)) AS score
    FROM traders t JOIN tokens k ON k.address = t.token
    WHERE (COALESCE(t.realized_pnl_usd, 0) + COALESCE(t.unrealized_pnl_usd, 0)) < 0 AND ${PEOPLE} {F}
    ORDER BY score ASC LIMIT ?`,
};

export async function hall(kind: Hall, q?: string, limit = 25): Promise<HallRow[]> {
  const db = getDb();
  if (!db) return [];
  const f = filter(q);
  const sql = HALL_SQL[kind].replaceAll("{F}", f.sql);
  const { results } = await db
    .prepare(sql)
    .bind(...f.args, limit)
    .all<HallRow>();
  return results;
}

export async function recentDeals(q?: string, limit = 30): Promise<DealView[]> {
  const db = getDb();
  if (!db) return [];
  const s = q?.trim();
  const where = s ? " AND (d.wallet LIKE ? OR k.symbol LIKE ? OR d.token = ?)" : "";
  const args = s ? [`${s}%`, `${s.replace(/^\$/, "")}%`, s] : [];
  const { results } = await db
    .prepare(
      `SELECT d.tx, d.token, k.symbol, k.image, d.wallet, d.kind, d.volume_usd, d.token_amount, d.price_usd,
        k.price_usd AS price_now, d.ts
       FROM deals d JOIN tokens k ON k.address = d.token
       WHERE d.price_usd > 0 AND k.price_usd > 0${where}
       ORDER BY d.ts DESC LIMIT ?`,
    )
    .bind(...args, limit)
    .all<Omit<DealView, "outcome_usd" | "change_pct">>();
  return results.map((d) => {
    const change = ((d.price_now ?? 0) / (d.price_usd ?? 1) - 1) * 100;
    const amt = d.token_amount ?? 0;
    const diff = amt * ((d.price_now ?? 0) - (d.price_usd ?? 0));
    return { ...d, change_pct: change, outcome_usd: d.kind === "sell" ? -diff : diff };
  });
}

export interface DayPick extends DealView {
  /** How many days back the pick was looked for. */
  days: number;
}

/**
 * Paper hand of the day: the sale from the recent deals that looks worst at today's price. It looks
 * at the last day first and widens to a week only when nothing there is worth showing.
 */
export async function paperHandOfDay(): Promise<DayPick | null> {
  const db = getDb();
  if (!db) return null;
  for (const days of [1, 2, 3, 7]) {
    const since = Date.now() - days * 86_400_000;
    const d = await db
      .prepare(
        `SELECT d.tx, d.token, k.symbol, k.image, d.wallet, d.kind, d.volume_usd, d.token_amount,
          d.price_usd, k.price_usd AS price_now, d.ts,
          d.token_amount * (k.price_usd - d.price_usd) AS missed
         FROM deals d JOIN tokens k ON k.address = d.token
         WHERE d.kind = 'sell' AND d.ts >= ? AND d.price_usd > 0 AND k.price_usd > 0
         ORDER BY missed DESC LIMIT 1`,
      )
      .bind(since)
      .first<Omit<DealView, "outcome_usd" | "change_pct"> & { missed: number }>();
    if (d && d.missed >= 1000) {
      const { missed, ...rest } = d;
      const change = ((d.price_now ?? 0) / (d.price_usd ?? 1) - 1) * 100;
      return { ...rest, outcome_usd: -missed, change_pct: change, days };
    }
  }
  return null;
}

export interface PipelineStatus {
  tokens: number;
  traders: number;
  deals: number;
  lastTick: number | null;
}

export async function pipelineStatus(): Promise<PipelineStatus | null> {
  const db = getDb();
  if (!db) return null;
  const row = await db
    .prepare(
      `SELECT (SELECT COUNT(*) FROM tokens WHERE traders_at IS NOT NULL) AS tokens,
        (SELECT COUNT(*) FROM traders) AS traders, (SELECT COUNT(*) FROM deals) AS deals,
        (SELECT ran_at FROM jobs WHERE name = 'tick') AS lastTick`,
    )
    .first<PipelineStatus>();
  return row;
}

export interface WalletTokenRow extends HallRow {}

export async function walletRows(wallet: string): Promise<HallRow[]> {
  const db = getDb();
  if (!db) return [];
  const { results } = await db
    .prepare(
      `${BASE}, (COALESCE(t.realized_pnl_usd, 0) + COALESCE(t.unrealized_pnl_usd, 0)) AS score
       FROM traders t JOIN tokens k ON k.address = t.token WHERE t.wallet = ? ORDER BY score DESC`,
    )
    .bind(wallet)
    .all<HallRow>();
  return results;
}

export interface TokenRow {
  address: string;
  cg_id: string | null;
  symbol: string | null;
  name: string | null;
  image: string | null;
  price_usd: number | null;
  market_cap_usd: number | null;
  liquidity_usd: number | null;
  volume_24h_usd: number | null;
  change_24h_pct: number | null;
  ath_usd: number | null;
  ath_date: string | null;
  traders_at: number | null;
  note: string | null;
}

export async function tokenRow(address: string): Promise<TokenRow | null> {
  const db = getDb();
  if (!db) return null;
  return db.prepare("SELECT * FROM tokens WHERE address = ?").bind(address).first<TokenRow>();
}

/** One wallet's position on one token, with each hall's headline number. */
export async function traderRow(
  wallet: string,
  token: string,
): Promise<(HallRow & { regret: number; total: number }) | null> {
  const db = getDb();
  if (!db) return null;
  const r = await db
    .prepare(
      `${BASE}, 0 AS score FROM traders t JOIN tokens k ON k.address = t.token
       WHERE t.wallet = ? AND t.token = ?`,
    )
    .bind(wallet, token)
    .first<HallRow>();
  if (!r) return null;
  const regret = (r.sell_amount ?? 0) * (r.ath_usd ?? 0) - (r.sell_usd ?? 0);
  const total = (r.realized_pnl_usd ?? 0) + (r.unrealized_pnl_usd ?? 0);
  return { ...r, regret, total };
}
