import "server-only";
import { MINTS } from "@/lib/solana/constants";
import { getMintInfo } from "@/lib/solana/rpc";
import { num, parseDeals, parseOnchainToken } from "@/pipeline/parse";
import { getDb } from "./db";
import { cgLive } from "./live";

/**
 * Rug alert: a few plain warning signs for a token someone holds, from live CoinGecko onchain data
 * (price candles, liquidity, holder concentration, last-24h big trades) and the Solana mint account.
 */

export type AlertLevel = "ok" | "watch" | "danger";

export interface Signal {
  level: AlertLevel;
  text: string;
}

export interface TokenAlert {
  address: string;
  symbol: string | null;
  name: string | null;
  image: string | null;
  priceUsd: number | null;
  level: AlertLevel;
  signals: Signal[];
  checkedAt: number;
}

const TTL = 5 * 60 * 1000;
const rank: Record<AlertLevel, number> = { ok: 0, watch: 1, danger: 2 };

type Json = Record<string, unknown>;
const get = (o: unknown, ...path: string[]): unknown =>
  path.reduce<unknown>((v, k) => (v && typeof v === "object" ? (v as Json)[k] : undefined), o);

const pct = (n: number) => `${Math.abs(n).toFixed(0)}%`;
const usd = (n: number) =>
  n >= 1e6
    ? `$${(n / 1e6).toFixed(1)}M`
    : n >= 1e3
      ? `$${(n / 1e3).toFixed(0)}k`
      : `$${n.toFixed(0)}`;

async function liquidityDayAgo(address: string, now: number): Promise<number | null> {
  const db = getDb();
  if (!db) return null;
  const row = await db
    .prepare(
      `SELECT liquidity_usd FROM snapshots WHERE token = ? AND ts BETWEEN ? AND ?
       ORDER BY ABS(ts - ?) LIMIT 1`,
    )
    .bind(address, now - 30 * 3600_000, now - 18 * 3600_000, now - 24 * 3600_000)
    .first<{ liquidity_usd: number | null }>()
    .catch(() => null);
  return row?.liquidity_usd ?? null;
}

export async function checkToken(address: string): Promise<TokenAlert> {
  const base = `/onchain/networks/solana/tokens/${address}`;
  const now = Date.now();
  const [token, info, candles, trades, mint, liqBefore] = await Promise.all([
    cgLive<Json>(base, TTL),
    cgLive<Json>(`${base}/info`, 60 * 60 * 1000),
    cgLive<Json>(`${base}/ohlcv/hour?aggregate=1&limit=24`, TTL),
    cgLive<Json>(`${base}/trades?trading_period=1d&trade_volume_in_usd_greater_than=1000`, TTL),
    getMintInfo(address).catch(() => null),
    liquidityDayAgo(address, now),
  ]);

  const market = token.data ? parseOnchainToken(token.data) : null;
  const signals: Signal[] = [];

  // 1. Price: how far below the last 24 hours' high.
  const list = get(candles.data, "data", "attributes", "ohlcv_list");
  if (Array.isArray(list) && list.length > 1 && market?.price_usd) {
    const highs = list.map((c) => num((c as unknown[])[2])).filter((v): v is number => v !== null);
    const high = Math.max(...highs);
    const drop = ((market.price_usd - high) / high) * 100;
    signals.push(
      drop <= -50
        ? { level: "danger", text: `Price is ${pct(drop)} below its high of the last 24 hours.` }
        : drop <= -20
          ? { level: "watch", text: `Price is ${pct(drop)} below its 24-hour high.` }
          : { level: "ok", text: `Price is within ${pct(drop)} of its 24-hour high.` },
    );
  }

  // 2. Liquidity: how much money sits in the pools, and whether it is being pulled.
  const liq = market?.liquidity_usd ?? null;
  if (liq !== null) {
    const change = liqBefore ? ((liq - liqBefore) / liqBefore) * 100 : null;
    if (liq < 10_000) {
      signals.push({
        level: "danger",
        text: `Only ${usd(liq)} left in the trading pools. Selling may be hard.`,
      });
    } else if (change !== null && change <= -50) {
      signals.push({
        level: "danger",
        text: `Liquidity fell ${pct(change)} in a day, to ${usd(liq)}. Someone may be pulling out.`,
      });
    } else if (change !== null && change <= -20) {
      signals.push({
        level: "watch",
        text: `Liquidity is down ${pct(change)} from a day ago, now ${usd(liq)}.`,
      });
    } else {
      const trend =
        change !== null ? `, ${change >= 0 ? "up" : "down"} ${pct(change)} in a day` : "";
      signals.push({ level: "ok", text: `${usd(liq)} in the trading pools${trend}.` });
    }
  }

  // 3. Big trades in the last 24 hours: are large wallets selling into buyers?
  if (trades.data) {
    const rows = parseDeals(trades.data, address);
    const sold = rows.filter((r) => r.kind === "sell").reduce((s, r) => s + (r.volume_usd ?? 0), 0);
    const bought = rows
      .filter((r) => r.kind !== "sell")
      .reduce((s, r) => s + (r.volume_usd ?? 0), 0);
    if (sold + bought > 0) {
      const ratio = bought > 0 ? sold / bought : Number.POSITIVE_INFINITY;
      signals.push(
        ratio >= 3
          ? {
              level: "danger",
              text: `Big wallets sold ${usd(sold)} and bought ${usd(bought)} in 24 hours. Heavy selling.`,
            }
          : ratio >= 1.5
            ? {
                level: "watch",
                text: `More big selling than buying today: ${usd(sold)} out, ${usd(bought)} in.`,
              }
            : { level: "ok", text: `Big trades today: ${usd(bought)} bought, ${usd(sold)} sold.` },
      );
    }
  }

  // 4. Holder concentration.
  const top10 = num(
    get(info.data, "data", "attributes", "holders", "distribution_percentage", "top_10"),
  );
  if (top10 !== null) {
    signals.push(
      top10 >= 70
        ? {
            level: "danger",
            text: `The 10 largest wallets hold ${top10.toFixed(0)}% of the supply. They can crash the price.`,
          }
        : top10 >= 40
          ? {
              level: "watch",
              text: `The 10 largest wallets hold ${top10.toFixed(0)}% of the supply.`,
            }
          : {
              level: "ok",
              text: `Supply is spread out: the top 10 wallets hold ${top10.toFixed(0)}%.`,
            },
    );
  }

  // 5. Mint authority, read from Solana itself.
  if (mint && address !== MINTS.USDC) {
    signals.push(
      mint.mintAuthority
        ? {
            level: "danger",
            text: "Someone can still create more of this token and dilute holders.",
          }
        : { level: "ok", text: "Nobody can create more of this token." },
    );
    if (mint.freezeAuthority) {
      signals.push({ level: "watch", text: "Someone can freeze holders' tokens." });
    }
  }

  const level = signals.reduce<AlertLevel>((m, s) => (rank[s.level] > rank[m] ? s.level : m), "ok");
  return {
    address,
    symbol: market?.symbol ?? null,
    name: market?.name ?? null,
    image: market?.image ?? null,
    priceUsd: market?.price_usd ?? null,
    level,
    signals: signals.sort((a, b) => rank[b.level] - rank[a.level]),
    checkedAt: Math.min(token.at, candles.at, trades.at),
  };
}
