import "server-only";
import type { History, Point } from "@/lib/analysis/chart-history";
import { cg } from "@/lib/coingecko/client";
import { getDb } from "./db";

type Ohlcv = { data?: { attributes?: { ohlcv_list?: number[][] } } };
type MarketChart = { prices?: number[][]; total_volumes?: number[][] };
type Pools = { data?: Array<{ attributes?: { address?: string } }> };

const HOUR = 3600;
const DAY = 86_400_000;

/** Daily OHLCV list (newest first, seconds) to ascending points with the day's range. */
function fromOhlcv(list: number[][] | undefined): Point[] {
  if (!list?.length) return [];
  return list
    .filter((r) => r.length >= 6 && r[4] > 0)
    .map((r): Point => [r[0] * 1000, r[4], r[5], r[3], r[2]])
    .sort((a, b) => a[0] - b[0]);
}

/** market_chart to one point per UTC day (it returns hourly data for short ranges). */
function fromMarketChart(m: MarketChart | null): Point[] {
  if (!m?.prices?.length) return [];
  const vol = new Map<number, number>();
  for (const [t, v] of m.total_volumes ?? []) vol.set(Math.floor(t / 86_400_000), v);
  const days = new Map<number, Point>();
  for (const [t, p] of m.prices) {
    if (!(p > 0)) continue;
    const d = Math.floor(t / 86_400_000);
    const prev = days.get(d);
    const low = Math.min(prev?.[3] ?? p, p);
    const high = Math.max(prev?.[4] ?? p, p);
    days.set(d, [t, p, vol.get(d) ?? prev?.[2] ?? 0, low, high]);
  }
  // Days with a single sample have no real range: keep the close only.
  return [...days.values()]
    .map((p): Point => (p[3] === p[4] ? [p[0], p[1], p[2]] : p))
    .sort((a, b) => a[0] - b[0]);
}

/**
 * Daily price history for a Solana token, from the most precise source that has it:
 * the token's onchain OHLCV (carries each day's low and high, which dates trades better),
 * then CoinGecko's coin chart, then the top pool's OHLCV.
 */
export async function priceHistory(address: string, days: number): Promise<History> {
  const limit = String(Math.min(1000, Math.max(7, days)));
  const onchain = await cg<Ohlcv | null>(
    `/onchain/networks/solana/tokens/${address}/ohlcv/day`,
    { aggregate: "1", limit, currency: "usd" },
    () => null,
    HOUR,
  );
  let points = fromOhlcv(onchain.data?.data?.attributes?.ohlcv_list);
  // Onchain OHLCV only reaches back about six months. When more was asked for and it stops
  // short, older days come from the coin chart below and the onchain days are kept on top.
  const short = points.length >= 7 && points[0][0] > Date.now() - (days - 7) * DAY;
  if (points.length >= 7 && !short) {
    return { points, origin: "onchain", source: onchain.source };
  }
  if (!points.length && onchain.source === "sample" && !onchain.error)
    return { points: [], origin: "none", source: "sample" };
  const recent = points;

  const db = getDb();
  const row = db
    ? await db
        .prepare("SELECT cg_id FROM tokens WHERE address = ?")
        .bind(address)
        .first<{ cg_id: string | null }>()
        .catch(() => null)
    : null;
  const range = days >= 1000 ? "max" : String(days);
  const chart = row?.cg_id
    ? await cg<MarketChart | null>(
        `/coins/${row.cg_id}/market_chart`,
        { vs_currency: "usd", days: range },
        () => null,
        HOUR,
      )
    : await cg<MarketChart | null>(
        `/coins/solana/contract/${address}/market_chart`,
        { vs_currency: "usd", days: range },
        () => null,
        HOUR,
      );
  points = fromMarketChart(chart.data);
  if (recent.length >= 7) {
    const cut = recent[0][0] - DAY / 2;
    const older = points.filter((p) => p[0] < cut);
    return older.length
      ? { points: [...older, ...recent], origin: "coins", source: onchain.source }
      : { points: recent, origin: "onchain", source: onchain.source };
  }
  if (points.length >= 7) return { points, origin: "coins", source: chart.source };

  const pools = await cg<Pools | null>(
    `/onchain/networks/solana/tokens/${address}/pools`,
    { page: "1" },
    () => null,
    HOUR,
  );
  const pool = pools.data?.data?.[0]?.attributes?.address;
  if (pool) {
    const p = await cg<Ohlcv | null>(
      `/onchain/networks/solana/pools/${pool}/ohlcv/day`,
      { aggregate: "1", limit, currency: "usd", token: address },
      () => null,
      HOUR,
    );
    points = fromOhlcv(p.data?.data?.attributes?.ohlcv_list);
    if (points.length >= 2) return { points, origin: "pool", source: p.source };
  }
  return { points: [], origin: "none", source: "live" };
}
