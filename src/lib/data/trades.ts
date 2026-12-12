import "server-only";
import type { TradeInput } from "@/lib/analysis/chart-history";
import { getDb } from "./db";
import { MAX_HUMAN_TRADES } from "./halls";

interface Row {
  id: string;
  name: string | null;
  avg_buy: number | null;
  avg_sell: number | null;
  bought: number | null;
  sold: number | null;
  buy_amount: number | null;
  balance: number | null;
  realized: number | null;
  open: number | null;
  missed: number | null;
}

const MISSED = `CASE WHEN k.ath_usd > 0 AND t.sell_amount > 0 AND t.sell_amount * k.ath_usd > t.sell_usd
  THEN t.sell_amount * k.ath_usd - t.sell_usd ELSE 0 END`;

const COLS = `t.avg_buy_usd AS avg_buy, t.avg_sell_usd AS avg_sell, t.buy_usd AS bought,
  t.sell_usd AS sold, t.buy_amount, t.balance, t.realized_pnl_usd AS realized,
  t.unrealized_pnl_usd AS open, ${MISSED} AS missed`;

export function toTrade(r: Row): TradeInput {
  const bought = r.buy_amount ?? 0;
  return {
    id: r.id,
    name: r.name,
    avgBuy: r.avg_buy,
    avgSell: r.avg_sell,
    bought: r.bought ?? 0,
    sold: r.sold ?? 0,
    realized: r.realized ?? 0,
    open: r.open ?? 0,
    missed: r.missed ?? 0,
    holding: bought > 0 && (r.balance ?? 0) > 0.2 * bought,
  };
}

/** The token's biggest human traders, by money taken or lost plus money missed at the top. */
export async function tokenTrades(token: string, limit = 25): Promise<TradeInput[]> {
  const db = getDb();
  if (!db) return [];
  const { results } = await db
    .prepare(
      `SELECT t.wallet AS id, t.label AS name, ${COLS}
       FROM traders t JOIN tokens k ON k.address = t.token
       WHERE t.token = ? AND COALESCE(t.wallet_type, '') NOT IN ('pool', 'program', 'contract', 'dex', 'lp')
         AND COALESCE(t.buy_count, 0) + COALESCE(t.sell_count, 0) <= ${MAX_HUMAN_TRADES}
       ORDER BY ABS(COALESCE(t.realized_pnl_usd, 0)) + ${MISSED} DESC LIMIT ?`,
    )
    .bind(token, limit)
    .all<Row>();
  return results.map(toTrade);
}

/** One wallet's biggest positions, one per token, named by symbol. */
export async function walletTrades(wallet: string, limit = 8): Promise<TradeInput[]> {
  const db = getDb();
  if (!db) return [];
  const { results } = await db
    .prepare(
      `SELECT t.token AS id, k.symbol AS name, ${COLS}
       FROM traders t JOIN tokens k ON k.address = t.token
       WHERE t.wallet = ?
       ORDER BY ABS(COALESCE(t.realized_pnl_usd, 0)) + ${MISSED} DESC LIMIT ?`,
    )
    .bind(wallet, limit)
    .all<Row>();
  return results.map(toTrade);
}
