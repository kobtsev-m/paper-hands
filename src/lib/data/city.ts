import "server-only";
import { getDb } from "./db";
import { MAX_HUMAN_TRADES } from "./halls";

/**
 * Data for the 3D trader city. One tower per trader (on a token page) or per token (on a wallet
 * page). Every number comes from the stored CoinGecko top-traders and wallet PnL responses.
 */
export interface Tower {
  /** Wallet address on a token city, token address on a wallet city. */
  id: string;
  /** Short name shown in the tooltip: a known label or symbol, otherwise the short address. */
  name: string | null;
  /** Realized profit or loss in USD. */
  realized: number;
  /** Profit or loss still open, at today's price. */
  open: number;
  /** What the sold tokens were worth at the all-time high, minus what the trader got. 0 if none. */
  missed: number;
  bought: number;
  sold: number;
}

export interface City {
  kind: "token" | "wallet";
  title: string;
  towers: Tower[];
}

interface Row {
  id: string;
  name: string | null;
  realized: number | null;
  open: number | null;
  missed: number | null;
  bought: number | null;
  sold: number | null;
}

const PEOPLE = `COALESCE(t.wallet_type, '') NOT IN ('pool', 'program', 'contract', 'dex', 'lp')
  AND COALESCE(t.buy_count, 0) + COALESCE(t.sell_count, 0) <= ${MAX_HUMAN_TRADES}`;

const MISSED = `CASE WHEN k.ath_usd > 0 AND t.sell_amount > 0 AND t.sell_amount * k.ath_usd > t.sell_usd
  THEN t.sell_amount * k.ath_usd - t.sell_usd ELSE 0 END`;

function tower(r: Row): Tower {
  return {
    id: r.id,
    name: r.name,
    realized: r.realized ?? 0,
    open: r.open ?? 0,
    missed: r.missed ?? 0,
    bought: r.bought ?? 0,
    sold: r.sold ?? 0,
  };
}

export async function tokenCity(token: string, limit = 64): Promise<City | null> {
  const db = getDb();
  if (!db) return null;
  const k = await db
    .prepare("SELECT symbol, name FROM tokens WHERE address = ?")
    .bind(token)
    .first<{ symbol: string | null; name: string | null }>();
  if (!k) return null;
  const { results } = await db
    .prepare(
      `SELECT t.wallet AS id, t.label AS name, t.realized_pnl_usd AS realized,
        t.unrealized_pnl_usd AS open, ${MISSED} AS missed, t.buy_usd AS bought, t.sell_usd AS sold
       FROM traders t JOIN tokens k ON k.address = t.token
       WHERE t.token = ? AND ${PEOPLE}
       ORDER BY ABS(COALESCE(t.realized_pnl_usd, 0)) + ${MISSED} DESC LIMIT ?`,
    )
    .bind(token, limit)
    .all<Row>();
  return { kind: "token", title: k.symbol ?? k.name ?? token, towers: results.map(tower) };
}

export async function walletCity(wallet: string): Promise<City | null> {
  const db = getDb();
  if (!db) return null;
  const { results } = await db
    .prepare(
      `SELECT t.token AS id, k.symbol AS name, t.realized_pnl_usd AS realized,
        t.unrealized_pnl_usd AS open, ${MISSED} AS missed, t.buy_usd AS bought, t.sell_usd AS sold
       FROM traders t JOIN tokens k ON k.address = t.token
       WHERE t.wallet = ? ORDER BY ABS(COALESCE(t.realized_pnl_usd, 0)) + ${MISSED} DESC LIMIT 64`,
    )
    .bind(wallet)
    .all<Row>();
  return { kind: "wallet", title: wallet, towers: results.map(tower) };
}
