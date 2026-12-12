/**
 * D1 writes. D1 limits bound parameters per statement and queries per invocation, so rows go in
 * as one JSON parameter and SQLite's json_each() expands them: one statement per table.
 * D1's free plan counts rows written per day, so rows that did not change are left alone.
 */
import type { D1Database, D1PreparedStatement } from "./env";
import type { DealRow, TraderRow } from "./parse";

const TRADER_COLS = [
  "token",
  "wallet",
  "label",
  "wallet_type",
  "realized_pnl_usd",
  "unrealized_pnl_usd",
  "buy_usd",
  "sell_usd",
  "buy_amount",
  "sell_amount",
  "balance",
  "avg_buy_usd",
  "avg_sell_usd",
  "buy_count",
  "sell_count",
  "updated_at",
  "source",
] as const;

const DEAL_COLS = [
  "tx",
  "token",
  "wallet",
  "kind",
  "volume_usd",
  "token_amount",
  "price_usd",
  "dex",
  "ts",
] as const;

const extract = (cols: readonly string[]) =>
  cols.map((c) => `json_extract(value, '$.${c}')`).join(", ");

/** Columns a trader upsert sets, and the condition that one of them really changed. */
const TRADER_SET = TRADER_COLS.filter((c) => c !== "token" && c !== "wallet");
const TRADER_CHANGED = TRADER_SET.filter((c) => c !== "updated_at")
  .map((c) => `traders.${c} IS NOT excluded.${c}`)
  .join(" OR ");

function upsertTraderRows(db: D1Database, rows: TraderRow[], onlyIf: string) {
  const set = TRADER_SET.map((c) => `${c} = excluded.${c}`).join(", ");
  return db
    .prepare(
      `INSERT INTO traders (${TRADER_COLS.join(", ")}) SELECT ${extract(TRADER_COLS)} FROM json_each(?) WHERE true
       ON CONFLICT (token, wallet) DO UPDATE SET ${set} WHERE ${onlyIf}`,
    )
    .bind(JSON.stringify(rows));
}

/** Top-trader rows win over wallet-PnL rows. Unchanged rows are not rewritten. */
export function upsertTraders(db: D1Database, rows: TraderRow[]): D1PreparedStatement | null {
  return rows.length ? upsertTraderRows(db, rows, `(${TRADER_CHANGED})`) : null;
}

/** Wallet-PnL rows never overwrite top-trader rows, which carry the true balance and labels. */
export function upsertWalletTraders(db: D1Database, rows: TraderRow[]): D1PreparedStatement | null {
  return rows.length
    ? upsertTraderRows(db, rows, `traders.source IS NOT 'top' AND (${TRADER_CHANGED})`)
    : null;
}

/** A trade never changes once made, so only new transactions are written. */
export function upsertDeals(db: D1Database, rows: DealRow[]): D1PreparedStatement | null {
  if (!rows.length) return null;
  return db
    .prepare(
      `INSERT OR IGNORE INTO deals (${DEAL_COLS.join(", ")}) SELECT ${extract(DEAL_COLS)} FROM json_each(?)`,
    )
    .bind(JSON.stringify(rows));
}

export async function getJob<T>(
  db: D1Database,
  name: string,
): Promise<{ ranAt: number; info: T | null }> {
  const row = await db
    .prepare("SELECT ran_at, info FROM jobs WHERE name = ?")
    .bind(name)
    .first<{ ran_at: number | null; info: string | null }>();
  let info: T | null = null;
  try {
    info = row?.info ? (JSON.parse(row.info) as T) : null;
  } catch {
    info = null;
  }
  return { ranAt: row?.ran_at ?? 0, info };
}

export function setJob(db: D1Database, name: string, ranAt: number, info: unknown) {
  return db
    .prepare("INSERT OR REPLACE INTO jobs (name, ran_at, info) VALUES (?, ?, ?)")
    .bind(name, ranAt, JSON.stringify(info ?? null));
}
