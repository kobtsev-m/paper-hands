/** Raw CoinGecko fetch for the pipeline. The API key stays on the server. */
import type { Env } from "./env";

export interface CgRaw<T = unknown> {
  ok: boolean;
  status: number;
  json: T | null;
  text: string;
}

export type CgFetch = <T = unknown>(path: string) => Promise<CgRaw<T>>;

export function makeCg(env: Env): CgFetch {
  const key = env.COINGECKO_API_KEY?.trim();
  const pro = env.COINGECKO_API_PLAN !== "demo";
  const base = pro ? "https://pro-api.coingecko.com/api/v3" : "https://api.coingecko.com/api/v3";
  return async <T>(path: string): Promise<CgRaw<T>> => {
    if (!key) return { ok: false, status: 0, json: null, text: "COINGECKO_API_KEY is not set" };
    try {
      const res = await fetch(`${base}${path}`, {
        headers: {
          accept: "application/json",
          [pro ? "x-cg-pro-api-key" : "x-cg-demo-api-key"]: key,
        },
      });
      const text = await res.text();
      let json: T | null = null;
      try {
        json = JSON.parse(text) as T;
      } catch {
        json = null;
      }
      return { ok: res.ok, status: res.status, json, text };
    } catch (err) {
      return { ok: false, status: 0, json: null, text: (err as Error).message };
    }
  };
}
