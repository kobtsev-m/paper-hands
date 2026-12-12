/**
 * One step of the data pipeline, run by the Worker's cron trigger (see worker.ts).
 * Each run does a small, bounded amount of work so it fits the Workers free plan:
 *  1. answers up to 3 queued probes (raw CoinGecko GETs, stored for inspection),
 *  2. refreshes the token list from CoinGecko markets when due, or
 *  3. refreshes one token: market data, top traders (3 sorts), large recent trades, a snapshot,
 *  4. then enriches a few wallets seen in large trades with their per-token PnL.
 * Everything stored comes from CoinGecko responses. Nothing is invented.
 */
import { type CgFetch, makeCg } from "./cg";
import type { D1PreparedStatement, Env } from "./env";
import {
  num,
  parseDeals,
  parseOnchainToken,
  parseTraders,
  parseWalletPnl,
  type TraderRow,
} from "./parse";
import { getJob, setJob, upsertDeals, upsertTraders, upsertWalletTraders } from "./store";

const NETWORK = "solana";
const UNIVERSE_EVERY_MS = 6 * 60 * 60 * 1000;
// Each token refresh rewrites the traders whose PnL moved with the price, so this sets most of
// the pipeline's D1 writes. Every 6 hours keeps them well under the free plan's daily limit.
const TOKEN_MIN_AGE_MS = 6 * 60 * 60 * 1000;
const PROBES_PER_TICK = 3;
const PROBE_BODY_MAX = 200_000;
const WALLETS_PER_TICK = 5;
const WALLET_REFRESH_MS = 24 * 60 * 60 * 1000;

/** Well-known Solana tokens, so the halls have famous stories even if a category call fails. */
export const SEED_COIN_IDS = [
  "dogwifcoin",
  "popcat",
  "official-trump",
  "melania-meme",
  "book-of-meme",
  "cat-in-a-dogs-world",
  "peanut-the-squirrel",
  "goatseus-maximus",
  "fartcoin",
  "moo-deng",
  "pudgy-penguins",
  "ai16z",
  "jupiter-exchange-solana",
];

const MARKET_QUERIES = [
  `/coins/markets?vs_currency=usd&ids=${SEED_COIN_IDS.join(",")}&per_page=50`,
  "/coins/markets?vs_currency=usd&category=solana-meme-coins&order=market_cap_desc&per_page=40",
];

interface PendingCoin {
  id: string;
  symbol: string | null;
  name: string | null;
  image: string | null;
  price: number | null;
  mcap: number | null;
  change: number | null;
  ath: number | null;
  athDate: string | null;
}

interface UniverseInfo {
  pending: PendingCoin[];
  skip: string[];
  last?: string;
}

export interface TickReport {
  probes: number;
  step: string;
  detail?: string;
}

export async function tick(env: Env, now = Date.now()): Promise<TickReport> {
  const cg = makeCg(env);
  const probes = await runProbes(env, cg, now);
  const universe = await getJob<UniverseInfo>(env.DB, "universe");
  const due = now - universe.ranAt > UNIVERSE_EVERY_MS;
  if (due || (universe.info?.pending.length ?? 0) > 0) {
    const detail = await universeStep(env, cg, now, universe, due);
    return record(env, now, { probes, step: "universe", detail });
  }
  const detail = await tokenStep(env, cg, now);
  const wallets = await walletStep(env, cg, now).catch((e) => `wallets failed: ${String(e)}`);
  return record(env, now, { probes, step: "token", detail: `${detail}; ${wallets}` });
}

async function record(env: Env, now: number, report: TickReport): Promise<TickReport> {
  await setJob(env.DB, "tick", now, report).run();
  return report;
}

async function runProbes(env: Env, cg: CgFetch, now: number): Promise<number> {
  const { results } = await env.DB.prepare(
    "SELECT id, path FROM probes WHERE done_at IS NULL ORDER BY id LIMIT ?",
  )
    .bind(PROBES_PER_TICK)
    .all<{ id: number; path: string }>();
  if (!results.length) return 0;
  const done = await Promise.all(
    results.map(async (p) => {
      const r = await cg(p.path);
      return env.DB.prepare(
        "UPDATE probes SET status = ?, body = ?, done_at = ? WHERE id = ?",
      ).bind(r.status, r.text.slice(0, PROBE_BODY_MAX), now, p.id);
    }),
  );
  await env.DB.batch(done);
  return results.length;
}

async function universeStep(
  env: Env,
  cg: CgFetch,
  now: number,
  job: { ranAt: number; info: UniverseInfo | null },
  due: boolean,
): Promise<string> {
  const info = job.info;
  const state: UniverseInfo = {
    pending: info?.pending ?? [],
    skip: info?.skip ?? [],
    last: info?.last,
  };
  const writes: D1PreparedStatement[] = [];

  if (due) {
    const known = new Set(
      (
        await env.DB.prepare("SELECT cg_id FROM tokens WHERE cg_id IS NOT NULL").all<{
          cg_id: string;
        }>()
      ).results.map((r) => r.cg_id),
    );
    const seen = new Set<string>();
    const notes: string[] = [];
    for (const q of MARKET_QUERIES) {
      const r = await cg<Record<string, unknown>[]>(q);
      notes.push(`${r.status}`);
      if (!r.ok || !Array.isArray(r.json)) continue;
      for (const c of r.json) {
        const id = String(c.id ?? "");
        if (!id || seen.has(id) || state.skip.includes(id)) continue;
        seen.add(id);
        const coin: PendingCoin = {
          id,
          symbol: typeof c.symbol === "string" ? c.symbol.toUpperCase() : null,
          name: typeof c.name === "string" ? c.name : null,
          image: typeof c.image === "string" ? c.image : null,
          price: num(c.current_price),
          mcap: num(c.market_cap),
          change: num(c.price_change_percentage_24h),
          ath: num(c.ath),
          athDate: typeof c.ath_date === "string" ? c.ath_date : null,
        };
        if (known.has(id)) {
          writes.push(
            env.DB.prepare(
              `UPDATE tokens SET symbol = ?, name = ?, image = ?, market_cap_usd = ?, change_24h_pct = ?,
               ath_usd = ?, ath_date = ?, market_at = ? WHERE cg_id = ?`,
            ).bind(
              coin.symbol,
              coin.name,
              coin.image,
              coin.mcap,
              coin.change,
              coin.ath,
              coin.athDate,
              now,
              id,
            ),
          );
        } else if (!state.pending.some((p) => p.id === id)) {
          state.pending.push(coin);
        }
      }
    }
    state.last = notes.join(",");
  }

  // Resolve Solana mint addresses for new coins, a few per run.
  const batch = state.pending.splice(0, 10);
  for (const coin of batch) {
    const r = await cg<Record<string, unknown>>(
      `/coins/${encodeURIComponent(coin.id)}?localization=false&tickers=false&market_data=false&community_data=false&developer_data=false&sparkline=false`,
    );
    if (r.status === 429) {
      state.pending.unshift(coin);
      break;
    }
    const platforms = (r.json?.platforms ?? {}) as Record<string, unknown>;
    const mint = typeof platforms.solana === "string" ? platforms.solana.trim() : "";
    if (!mint) {
      state.skip.push(coin.id);
      continue;
    }
    writes.push(
      env.DB.prepare(
        `INSERT INTO tokens (address, cg_id, symbol, name, image, price_usd, market_cap_usd, change_24h_pct,
         ath_usd, ath_date, market_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(address) DO UPDATE SET cg_id = excluded.cg_id, ath_usd = excluded.ath_usd,
         ath_date = excluded.ath_date, market_at = excluded.market_at`,
      ).bind(
        mint,
        coin.id,
        coin.symbol,
        coin.name,
        coin.image,
        coin.price,
        coin.mcap,
        coin.change,
        coin.ath,
        coin.athDate,
        now,
      ),
    );
  }

  writes.push(setJob(env.DB, "universe", due ? now : job.ranAt, state));
  await env.DB.batch(writes);
  return `resolved ${batch.length}, pending ${state.pending.length}, skipped ${state.skip.length}`;
}

async function tokenStep(env: Env, cg: CgFetch, now: number): Promise<string> {
  const token = await env.DB.prepare(
    `SELECT address, symbol FROM tokens WHERE enabled = 1 AND (traders_at IS NULL OR traders_at < ?)
     ORDER BY COALESCE(traders_at, 0) LIMIT 1`,
  )
    .bind(now - TOKEN_MIN_AGE_MS)
    .first<{ address: string; symbol: string | null }>();
  if (!token) return "nothing due";

  const base = `/onchain/networks/${NETWORK}/tokens/${token.address}`;
  const sorts = ["realized_pnl_usd_desc", "total_buy_usd_desc", "total_sell_usd_desc"];
  const [info, deals, ...traderRes] = await Promise.all([
    cg(base),
    cg(`${base}/trades?trading_period=7d&trade_volume_in_usd_greater_than=1000`),
    ...sorts.map((s) => cg(`${base}/top_traders?traders=50&sort=${s}&include_address_label=true`)),
  ]);

  const byWallet = new Map<string, TraderRow>();
  for (const r of traderRes)
    if (r.ok) for (const t of parseTraders(r.json, token.address, now)) byWallet.set(t.wallet, t);
  const traders = [...byWallet.values()];
  const dealRows = deals.ok ? parseDeals(deals.json, token.address) : [];
  const market = info.ok ? parseOnchainToken(info.json) : null;

  const writes: D1PreparedStatement[] = [];
  const t1 = upsertTraders(env.DB, traders);
  if (t1) writes.push(t1);
  const d1 = upsertDeals(env.DB, dealRows);
  if (d1) writes.push(d1);
  if (market) {
    writes.push(
      env.DB.prepare(
        `UPDATE tokens SET symbol = COALESCE(symbol, ?), name = COALESCE(name, ?), image = COALESCE(image, ?),
         price_usd = ?, fdv_usd = ?, liquidity_usd = ?, volume_24h_usd = ?,
         market_cap_usd = COALESCE(?, market_cap_usd) WHERE address = ?`,
      ).bind(
        market.symbol,
        market.name,
        market.image,
        market.price_usd,
        market.fdv_usd,
        market.liquidity_usd,
        market.volume_24h_usd,
        market.market_cap_usd,
        token.address,
      ),
      env.DB.prepare(
        "INSERT OR REPLACE INTO snapshots (token, ts, price_usd, liquidity_usd, volume_24h_usd) VALUES (?, ?, ?, ?, ?)",
      ).bind(token.address, now, market.price_usd, market.liquidity_usd, market.volume_24h_usd),
    );
  }
  const statuses = [info.status, deals.status, ...traderRes.map((r) => r.status)].join(",");
  const note = traderRes.every((r) => !r.ok) ? `no top traders (${statuses})` : null;
  writes.push(
    env.DB.prepare(
      "UPDATE tokens SET traders_at = ?, deals_at = ?, note = ? WHERE address = ?",
    ).bind(now, now, note, token.address),
    env.DB.prepare(
      "INSERT OR IGNORE INTO wallets (wallet, seen_at) SELECT DISTINCT wallet, ? FROM deals WHERE token = ? AND wallet IS NOT NULL",
    ).bind(now, token.address),
  );
  await env.DB.batch(writes);
  return `${token.symbol ?? token.address}: ${traders.length} traders, ${dealRows.length} deals [${statuses}]`;
}

/**
 * Enriches wallets seen in large trades: new ones first (biggest trade first), then stale ones.
 * CoinGecko's wallet PnL lists every token the wallet traded; rows for tracked tokens go into traders.
 */
async function walletStep(env: Env, cg: CgFetch, now: number): Promise<string> {
  const { results: picks } = await env.DB.prepare(
    `SELECT w.wallet FROM wallets w
     WHERE w.pnl_at IS NULL OR w.pnl_at < ?
     ORDER BY w.pnl_at IS NOT NULL, w.pnl_at,
       (SELECT MAX(d.volume_usd) FROM deals d WHERE d.wallet = w.wallet) DESC
     LIMIT ?`,
  )
    .bind(now - WALLET_REFRESH_MS, WALLETS_PER_TICK)
    .all<{ wallet: string }>();
  if (!picks.length) return "no wallets due";
  const { results: toks } = await env.DB.prepare("SELECT address FROM tokens").all<{
    address: string;
  }>();
  const tracked = new Set(toks.map((t) => t.address));

  const res = await Promise.all(
    picks.map((p) => cg(`/onchain/wallets/${p.wallet}/pnl?networks=solana&per_page=100`)),
  );
  const writes: D1PreparedStatement[] = [];
  const rows: TraderRow[] = [];
  res.forEach((r, i) => {
    const wallet = picks[i].wallet;
    const parsed = r.ok ? parseWalletPnl(r.json, wallet, tracked, now) : null;
    if (parsed) rows.push(...parsed.rows);
    writes.push(
      env.DB.prepare(
        `UPDATE wallets SET pnl_at = ?, status = ?, tokens = ?, realized_pnl_usd = ?, unrealized_pnl_usd = ?,
          wins = ?, sold = ?, trades = ?, record_pnl_usd = ? WHERE wallet = ?`,
      ).bind(
        now,
        r.status,
        parsed?.tokens ?? null,
        parsed?.realized ?? null,
        parsed?.unrealized ?? null,
        parsed?.wins ?? null,
        parsed?.sold ?? null,
        parsed?.trades ?? null,
        parsed?.recordPnl ?? null,
        wallet,
      ),
    );
  });
  const up = upsertWalletTraders(env.DB, rows);
  if (up) writes.push(up);
  await env.DB.batch(writes);
  return `wallets ${picks.length} [${res.map((r) => r.status).join(",")}], ${rows.length} rows`;
}
