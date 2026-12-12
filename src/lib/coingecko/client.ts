import "server-only";

/**
 * Thin CoinGecko client for route handlers.
 * - Analyst plan (hackathon key): COINGECKO_API_PLAN=pro  -> pro-api.coingecko.com + x-cg-pro-api-key
 * - Demo key:                     COINGECKO_API_PLAN=demo -> api.coingecko.com     + x-cg-demo-api-key
 * - No key: falls back to bundled sample fixtures so the UI always renders.
 * The key never leaves the server.
 */

export type DataSource = "live" | "sample";

export interface CgResult<T> {
  data: T;
  source: DataSource;
  error?: string;
}

// Read env per call, not at module load: on Cloudflare Workers the bindings arrive per request.
function config() {
  const key = process.env.COINGECKO_API_KEY?.trim();
  const plan = process.env.COINGECKO_API_PLAN === "demo" ? "demo" : "pro";
  const base =
    plan === "pro" ? "https://pro-api.coingecko.com/api/v3" : "https://api.coingecko.com/api/v3";
  return { key, plan, base, sample: process.env.USE_SAMPLE_DATA === "1" || !key };
}

export async function cg<T>(
  path: string,
  params: Record<string, string | undefined>,
  fallback: () => T,
  revalidateSeconds = 60,
): Promise<CgResult<T>> {
  const { key, plan, base, sample } = config();
  if (sample) return { data: fallback(), source: "sample" };

  const url = new URL(`${base}${path}`);
  for (const [k, v] of Object.entries(params)) if (v !== undefined) url.searchParams.set(k, v);

  try {
    const res = await fetch(url, {
      headers: {
        accept: "application/json",
        [plan === "pro" ? "x-cg-pro-api-key" : "x-cg-demo-api-key"]: key as string,
      },
      next: { revalidate: revalidateSeconds },
    });
    if (!res.ok) throw new Error(`CoinGecko ${res.status} on ${path}`);
    return { data: (await res.json()) as T, source: "live" };
  } catch (err) {
    // Degrade to sample data instead of a blank screen, and say so in the UI.
    return { data: fallback(), source: "sample", error: (err as Error).message };
  }
}

export function worstSource(...sources: DataSource[]): DataSource {
  return sources.includes("sample") ? "sample" : "live";
}
