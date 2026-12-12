import "server-only";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { makeCg } from "@/pipeline/cg";
import type { Env } from "@/pipeline/env";

/**
 * Live CoinGecko read with a short D1 cache, for things that can't be precomputed:
 * a wallet someone pastes, or the tokens on someone's watchlist.
 */
export async function cgLive<T>(
  path: string,
  ttlMs: number,
): Promise<{ data: T | null; at: number }> {
  let env: Env;
  try {
    env = getCloudflareContext().env as unknown as Env;
  } catch {
    return { data: null, at: Date.now() };
  }
  const now = Date.now();
  const db = env.DB;
  if (db) {
    const hit = await db
      .prepare("SELECT ts, status, body FROM cache WHERE key = ?")
      .bind(path)
      .first<{ ts: number; status: number; body: string }>()
      .catch(() => null);
    if (hit && now - hit.ts < ttlMs && hit.status === 200) {
      try {
        return { data: JSON.parse(hit.body) as T, at: hit.ts };
      } catch {
        // fall through to a fresh read
      }
    }
  }
  const r = await makeCg(env)<T>(path);
  if (db && r.ok) {
    await db
      .prepare("INSERT OR REPLACE INTO cache (key, ts, status, body) VALUES (?, ?, ?, ?)")
      .bind(path, now, r.status, r.text)
      .run()
      .catch(() => null);
  }
  return { data: r.ok ? r.json : null, at: now };
}
