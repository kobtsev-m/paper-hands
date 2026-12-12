import "server-only";
import { assess, type Level } from "@/lib/analysis/risk";
import { usd } from "@/lib/utils/format";
import { getDb } from "./db";
import { DARK_ICONS } from "./examples";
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
  token: string;
  symbol: string | null;
  image: string | null;
  kind: "early" | "clean";
  got: number;
  worth: number;
  realized: number;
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
export async function riskBoard(limit = 12): Promise<RiskCard[]> {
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
        ? /own|ownership/i.test(worst.title) && top10 !== null
          ? `Top 10 wallets hold ${top10.toFixed(0)}%`
          : worst.title
        : [
            t.liquidity_usd ? `${usd(t.liquidity_usd)} in pools` : null,
            top10 !== null ? `top 10 hold ${top10.toFixed(0)}%` : null,
          ]
            .filter(Boolean)
            .join(", ") || "Nothing stands out";
      return {
        address: t.address,
        symbol: t.symbol,
        image: DARK_ICONS.has(t.symbol.toUpperCase()) ? null : t.image,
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

/**
 * Wallet stats: wallets with one standout sale on a tracked token. Some sold far too early, some
 * got out above today's price. One trade per card, so it matches what the full stats show for it.
 */
export async function walletBoard(each = 3): Promise<WalletCard[]> {
  const db = getDb();
  if (!db) return [];
  const base = `SELECT t.wallet, t.token, k.symbol, k.image, t.sell_usd AS got,
      t.sell_amount * k.price_usd AS worth, COALESCE(t.realized_pnl_usd, 0) AS realized
    FROM traders t JOIN tokens k ON k.address = t.token
    WHERE t.sell_usd > 5000 AND t.sell_amount > 0 AND k.price_usd > 0
      AND COALESCE(t.wallet_type, '') NOT IN ('pool', 'program', 'contract', 'dex', 'lp')
      AND COALESCE(t.buy_count, 0) + COALESCE(t.sell_count, 0) <= ${MAX_HUMAN_TRADES}`;
  type Row = Omit<WalletCard, "kind">;
  const [{ results: early }, { results: clean }] = await Promise.all([
    db
      .prepare(`${base} ORDER BY t.sell_amount * k.price_usd - t.sell_usd DESC LIMIT 30`)
      .all<Row>(),
    db
      .prepare(
        `${base} AND t.avg_sell_usd >= k.price_usd AND t.realized_pnl_usd > 0
         ORDER BY t.realized_pnl_usd DESC LIMIT 30`,
      )
      .all<Row>(),
  ]);
  const wallets = new Set<string>();
  const tokens = new Set<string>();
  const pick = (rows: Row[], kind: WalletCard["kind"]): WalletCard[] => {
    const out: WalletCard[] = [];
    for (const r of rows) {
      if (out.length >= each || wallets.has(r.wallet) || tokens.has(r.token)) continue;
      wallets.add(r.wallet);
      tokens.add(r.token);
      out.push({ ...r, kind });
    }
    return out;
  };
  const a = pick(early, "early");
  tokens.clear();
  return [...a, ...pick(clean, "clean")];
}
