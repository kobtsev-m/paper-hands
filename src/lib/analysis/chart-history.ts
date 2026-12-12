/**
 * Price history helpers shared by the server route and the charts. Pure functions, no I/O.
 *
 * CoinGecko gives each top trader's average buy and sell price, not the dates of the trades.
 * estimateTrade() places a trade where the price history matched those averages, so every date
 * it returns is an estimate and the UI says "around".
 */

/** One day: time in ms, closing price, volume in USD, and the day's low and high when known. */
export type Point = [t: number, price: number, volume: number, low?: number, high?: number];

export interface History {
  points: Point[];
  /** Where the prices came from, for the footnote. */
  origin: "onchain" | "coins" | "pool" | "none";
  source: "live" | "sample";
}

export interface TradeInput {
  /** Wallet on a token chart, token address on a wallet timeline. */
  id: string;
  name: string | null;
  avgBuy: number | null;
  avgSell: number | null;
  bought: number;
  sold: number;
  realized: number;
  open: number;
  missed: number;
  /** True when the trader still holds a meaningful part of what they bought. */
  holding: boolean;
}

export interface Trade extends TradeInput {
  /** Estimated entry, or the first day of the history when the trader never bought on market. */
  buyAt: number;
  /** Estimated exit, or the last day when the trader never sold. */
  sellAt: number;
  buyPrice: number | null;
  sellPrice: number | null;
  /** False when there was no price to match, so the bar spans the whole range. */
  dated: boolean;
}

const DAY = 86_400_000;

/** How far (in log space) a target price sits from one day's trading range. 0 means it traded there. */
function miss(target: number, p: Point): number {
  const [, close, , low, high] = p;
  if (low !== undefined && high !== undefined && low > 0 && high > 0) {
    if (target >= low && target <= high) return 0;
    return Math.min(Math.abs(Math.log(target / low)), Math.abs(Math.log(target / high)));
  }
  return close > 0 ? Math.abs(Math.log(target / close)) : Number.POSITIVE_INFINITY;
}

/**
 * Picks the buy day and sell day (buy on or before sell) whose prices best match the trader's
 * averages. Ties go to the earliest day, which is usually right for traders who rode a launch.
 */
export function estimateTrade(points: Point[], t: TradeInput): Trade {
  const n = points.length;
  const first = n ? points[0][0] : Date.now() - 365 * DAY;
  const last = n ? points[n - 1][0] : Date.now();
  const buy = t.avgBuy && t.avgBuy > 0 && t.bought > 0 ? t.avgBuy : null;
  const sell = t.avgSell && t.avgSell > 0 && t.sold > 0 ? t.avgSell : null;
  const base = { ...t, buyPrice: buy, sellPrice: sell };
  if (!n || (!buy && !sell)) return { ...base, buyAt: first, sellAt: last, dated: false };

  if (!sell) {
    let bi = 0;
    for (let i = 1; i < n; i++)
      if (miss(buy as number, points[i]) < miss(buy as number, points[bi])) bi = i;
    return { ...base, buyAt: points[bi][0], sellAt: last, dated: true };
  }
  if (!buy) {
    let si = 0;
    for (let i = 1; i < n; i++) if (miss(sell, points[i]) < miss(sell, points[si])) si = i;
    return { ...base, buyAt: first, sellAt: points[si][0], dated: true };
  }

  // Best buy day up to each index, then the sell day that minimises buy miss + sell miss.
  let bestBuy = 0;
  let bestBuyMiss = miss(buy, points[0]);
  let pick = { b: 0, s: 0, cost: Number.POSITIVE_INFINITY };
  for (let i = 0; i < n; i++) {
    const m = miss(buy, points[i]);
    if (m < bestBuyMiss) {
      bestBuyMiss = m;
      bestBuy = i;
    }
    const cost = bestBuyMiss + miss(sell, points[i]);
    if (cost < pick.cost - 1e-9) pick = { b: bestBuy, s: i, cost };
  }
  return {
    ...base,
    buyAt: points[pick.b][0],
    sellAt: t.holding ? last : points[pick.s][0],
    dated: true,
  };
}

export interface ChartEvent {
  t: number;
  price: number;
  kind: "top" | "pump" | "dump" | "volume";
  label: string;
}

/**
 * What the data itself shows: the all-time high in range, the biggest one-day rises and falls,
 * and days with unusual volume. No news, listings or posts: CoinGecko doesn't give us causes.
 */
export function findEvents(points: Point[], max = 3): ChartEvent[] {
  if (points.length < 3) return [];
  const out: ChartEvent[] = [];
  let top = 0;
  for (let i = 1; i < points.length; i++) if (points[i][1] > points[top][1]) top = i;
  out.push({
    t: points[top][0],
    price: points[top][1],
    kind: "top",
    label: "Highest close in range",
  });

  const moves = points
    .slice(1)
    .map((p, i) => ({ p, r: points[i][1] > 0 && p[1] > 0 ? p[1] / points[i][1] - 1 : 0 }))
    .filter((m) => Number.isFinite(m.r));
  const pumps = [...moves].sort((a, b) => b.r - a.r).filter((m) => m.r >= 0.25);
  const dumps = [...moves].sort((a, b) => a.r - b.r).filter((m) => m.r <= -0.2);
  for (const m of pumps.slice(0, max)) {
    out.push({
      t: m.p[0],
      price: m.p[1],
      kind: "pump",
      label: `Up ${Math.round(m.r * 100)}% in a day`,
    });
  }
  for (const m of dumps.slice(0, max)) {
    out.push({
      t: m.p[0],
      price: m.p[1],
      kind: "dump",
      label: `Down ${Math.round(-m.r * 100)}% in a day`,
    });
  }

  // Volume against the median of the 30 days before it.
  const spikes: Array<{ p: Point; x: number }> = [];
  for (let i = 7; i < points.length; i++) {
    const prior = points
      .slice(Math.max(0, i - 30), i)
      .map((p) => p[2])
      .filter((v) => v > 0)
      .sort((a, b) => a - b);
    if (prior.length < 5) continue;
    const median = prior[Math.floor(prior.length / 2)];
    const x = median > 0 ? points[i][2] / median : 0;
    if (x >= 5) spikes.push({ p: points[i], x });
  }
  for (const s of spikes.sort((a, b) => b.x - a.x).slice(0, max)) {
    out.push({
      t: s.p[0],
      price: s.p[1],
      kind: "volume",
      label: `Volume ${Math.round(s.x)}x its usual`,
    });
  }
  // One marker per day: the first kind pushed wins, so the top beats a pump on the same day.
  const seen = new Set<number>();
  return out
    .filter((e) => {
      const d = Math.floor(e.t / DAY);
      if (seen.has(d)) return false;
      seen.add(d);
      return true;
    })
    .sort((a, b) => a.t - b.t);
}

/** How closely a stablecoin held $1: the widest gap, and the lowest close with its day. */
export function pegSummary(points: Point[]) {
  if (!points.length) return null;
  let low = points[0];
  let gap = 0;
  for (const p of points) {
    if (p[1] < low[1]) low = p;
    gap = Math.max(gap, Math.abs(p[1] - 1));
  }
  return { gapPct: gap * 100, low: low[1], lowAt: low[0] };
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "Jan 18, 2025", in UTC so server and browser agree. */
export function day(t: number, withYear = true): string {
  const d = new Date(t);
  const s = `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
  return withYear ? `${s}, ${d.getUTCFullYear()}` : s;
}

/** "Jan 18 to Apr 15, 2025", or with both years when they differ. */
export function span(a: number, b: number): string {
  const ya = new Date(a).getUTCFullYear();
  const yb = new Date(b).getUTCFullYear();
  if (Math.abs(b - a) < DAY) return day(a);
  return ya === yb ? `${day(a, false)} to ${day(b)}` : `${day(a)} to ${day(b)}`;
}

export function monthLabel(t: number, withYear: boolean): string {
  const d = new Date(t);
  return withYear ? `${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}` : MONTHS[d.getUTCMonth()];
}

/** First-of-month ticks between a and b, thinned to at most `max`. */
export function monthTicks(a: number, b: number, max = 7): number[] {
  const d = new Date(a);
  let y = d.getUTCFullYear();
  let m = d.getUTCMonth() + 1;
  const out: number[] = [];
  for (;;) {
    if (m > 11) {
      m = 0;
      y++;
    }
    const t = Date.UTC(y, m, 1);
    if (t > b) break;
    out.push(t);
    m++;
  }
  const step = Math.max(1, Math.ceil(out.length / max));
  return out.filter((_, i) => i % step === 0);
}
