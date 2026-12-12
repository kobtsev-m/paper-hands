import "server-only";
import { usd } from "@/lib/format";
import { paperTier } from "@/lib/paper";
import { assess, type Level } from "@/lib/risk";
import { getDb } from "./db";
import { MAX_HUMAN_TRADES } from "./halls";
import { cgLive } from "./live";

/**
 * Preview boards for the three tool pages, so a first visit shows real data before anyone types.
 * They read stored data, plus token info that changes slowly and is cached for hours.
 */

export interface RiskCard {
  address: string;
  symbol: string;
  image: string | null;
  verdict: Level;
  reason: string;
  change24: number | null;
}

export interface SignalRow {
  address: string;
  symbol: string;
  image: string | null;
  level: "watch" | "danger";
  text: string;
}

export interface WalletCard {
  wallet: string;
  score: number;
  tier: string;
  got: number;
  worth: number;
  realized: number;
  tokens: number;
}

interface TokenRow {
  address: string;
  symbol: string;
  image: string | null;
  liquidity_usd: number | null;
  volume_24h_usd: number | null;
  change_24h_pct: number | null;
  market_cap_usd: number | null;
}

type Json = Record<string, unknown>;
const get = (o: unknown, ...path: string[]): unknown =>
  path.reduce<unknown>((v, k) => (v && typeof v === "object" ? (v as Json)[k] : undefined), o);
const toNum = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
/** CoinGecko writes "no" when nobody holds the authority. */
const authority = (v: unknown): string | null =>
  typeof v === "string" && v && v !== "no" ? v : null;

const INFO_TTL = 6 * 3600_000;

async function topTokens(limit: number): Promise<TokenRow[]> {
  const db = getDb();
  if (!db) return [];
  const { results } = await db
    .prepare(
      `SELECT address, symbol, image, liquidity_usd, volume_24h_usd, change_24h_pct, market_cap_usd
       FROM tokens WHERE enabled = 1 AND symbol IS NOT NULL AND market_cap_usd > 0
       ORDER BY market_cap_usd DESC LIMIT ?`,
    )
    .bind(limit)
    .all<TokenRow>();
  return results;
}

/** Before you buy: a quick read on the biggest tracked tokens, worst first. */
export async function riskBoard(limit = 11): Promise<RiskCard[]> {
  const tokens = await topTokens(limit);
  const cards = await Promise.all(
    tokens.map(async (t): Promise<RiskCard> => {
      const info = await cgLive<Json>(
        `/onchain/networks/solana/tokens/${t.address}/info`,
        INFO_TTL,
      ).catch(() => ({ data: null }));
      const a = get(info.data, "data", "attributes");
      const top10 = toNum(get(a, "holders", "distribution_percentage", "top_10"));
      const r = assess({
        symbol: t.symbol,
        liquidityUsd: t.liquidity_usd,
        volume24Usd: t.volume_24h_usd,
        change24Pct: t.change_24h_pct,
        poolAgeDays: null,
        gtScore: toNum(get(a, "gt_score")),
        top10Pct: top10,
        holders: toNum(get(a, "holders", "count")),
        mintAuthority: a ? authority(get(a, "mint_authority")) : null,
        freezeAuthority: a ? authority(get(a, "freeze_authority")) : null,
        isStablecoin: false,
      });
      const worst = r.checks.find((c) => c.level === r.verdict && c.level !== "good");
      const reason = worst
        ? worst.title
        : [
            t.liquidity_usd ? `${usd(t.liquidity_usd)} in pools` : null,
            top10 !== null ? `top 10 hold ${top10.toFixed(0)}%` : null,
          ]
            .filter(Boolean)
            .join(", ") || "Nothing stands out";
      return {
        address: t.address,
        symbol: t.symbol,
        image: t.image,
        verdict: r.verdict,
        reason,
        change24: t.change_24h_pct,
      };
    }),
  );
  const order: Record<Level, number> = { bad: 0, warn: 1, good: 2 };
  return cards.sort((x, y) => order[x.verdict] - order[y.verdict]);
}

/** Rug alert: the loudest warning signs across tracked tokens right now. */
export async function signalBoard(limit = 6): Promise<SignalRow[]> {
  const db = getDb();
  if (!db) return [];
  const since = Date.now() - 24 * 3600_000;
  const [{ results: tokens }, { results: flows }] = await Promise.all([
    db
      .prepare(
        `SELECT address, symbol, image, liquidity_usd, volume_24h_usd, change_24h_pct, market_cap_usd
         FROM tokens WHERE enabled = 1 AND symbol IS NOT NULL AND market_cap_usd > 0`,
      )
      .all<TokenRow>(),
    db
      .prepare(
        `SELECT token,
           SUM(CASE WHEN kind = 'sell' THEN volume_usd ELSE 0 END) AS sold,
           SUM(CASE WHEN kind <> 'sell' THEN volume_usd ELSE 0 END) AS bought
         FROM deals WHERE ts > ? GROUP BY token`,
      )
      .bind(since)
      .all<{ token: string; sold: number; bought: number }>(),
  ]);
  const flow = new Map(flows.map((f) => [f.token, f]));
  const rows: Array<SignalRow & { weight: number }> = [];
  for (const t of tokens) {
    const found: Array<{ level: "watch" | "danger"; text: string; weight: number }> = [];
    const liq = t.liquidity_usd;
    if (liq !== null && liq < 100_000) {
      const cap = t.market_cap_usd ? ` for a ${usd(t.market_cap_usd)} token` : "";
      found.push({
        level: liq < 25_000 ? "danger" : "watch",
        text: `Only ${usd(liq)} in the trading pools${cap}. Selling could be hard.`,
        weight: liq < 25_000 ? 3 : 1.5,
      });
    }
    const ch = t.change_24h_pct;
    if (ch !== null && ch <= -10) {
      found.push({
        level: ch <= -30 ? "danger" : "watch",
        text: `Price is down ${Math.abs(ch).toFixed(0)}% in 24 hours.`,
        weight: Math.abs(ch) / 10,
      });
    }
    const f = flow.get(t.address);
    if (f && f.sold >= 10_000) {
      const ratio = f.bought > 0 ? f.sold / f.bought : Number.POSITIVE_INFINITY;
      if (ratio >= 1.5) {
        found.push({
          level: ratio >= 3 ? "danger" : "watch",
          text: `Big wallets sold ${usd(f.sold)} and bought ${usd(f.bought)} in 24 hours.`,
          weight: Math.min(ratio, 6),
        });
      }
    }
    if (found.length === 0) continue;
    found.sort((a, b) =>
      a.level === b.level ? b.weight - a.weight : a.level === "danger" ? -1 : 1,
    );
    rows.push({
      address: t.address,
      symbol: t.symbol,
      image: t.image,
      level: found[0].level,
      text: found.map((x) => x.text).join(" "),
      weight: found.reduce((s, x) => s + x.weight + (x.level === "danger" ? 10 : 0), 0),
    });
  }
  return rows
    .sort((a, b) => b.weight - a.weight)
    .slice(0, limit)
    .map(({ weight: _w, ...r }) => r);
}

/** Wallet stats: wallets that sold far too early, and wallets that got out well. */
export async function walletBoard(each = 3): Promise<WalletCard[]> {
  const db = getDb();
  if (!db) return [];
  const gaveUp = "MAX(t.sell_amount * k.price_usd - t.sell_usd, 0)";
  const base = `SELECT t.wallet, COUNT(*) AS tokens, SUM(t.sell_usd) AS got,
      SUM(${gaveUp}) AS gave_up, SUM(t.sell_amount * k.price_usd) AS worth,
      SUM(COALESCE(t.realized_pnl_usd, 0)) AS realized
    FROM traders t JOIN tokens k ON k.address = t.token
    WHERE t.sell_usd > 0 AND t.sell_amount > 0 AND k.price_usd > 0
      AND COALESCE(t.wallet_type, '') NOT IN ('pool', 'program', 'contract', 'dex', 'lp')
      AND COALESCE(t.buy_count, 0) + COALESCE(t.sell_count, 0) <= ${MAX_HUMAN_TRADES}
    GROUP BY t.wallet HAVING got > 5000`;
  type Row = {
    wallet: string;
    tokens: number;
    got: number;
    gave_up: number;
    worth: number;
    realized: number;
  };
  const [{ results: paper }, { results: clean }] = await Promise.all([
    db
      .prepare(`${base} AND gave_up * 100 >= 70 * (got + gave_up) ORDER BY gave_up DESC LIMIT ?`)
      .bind(each)
      .all<Row>(),
    db
      .prepare(`${base} AND gave_up * 100 < 15 * (got + gave_up) ORDER BY realized DESC LIMIT ?`)
      .bind(each)
      .all<Row>(),
  ]);
  return [...paper, ...clean].map((r) => {
    const score = Math.round((100 * r.gave_up) / (r.got + r.gave_up));
    return {
      wallet: r.wallet,
      score,
      tier: paperTier(score),
      got: r.got,
      worth: r.worth,
      realized: r.realized,
      tokens: r.tokens,
    };
  });
}
