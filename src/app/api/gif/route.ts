import { NextResponse } from "next/server";

/**
 * One reaction GIF from KLIPY for a share card. The key lives in the KLIPY_API_KEY Worker secret.
 * Without it, or when KLIPY has nothing, this answers { url: null } and the card shows no GIF.
 */
export async function GET(req: Request) {
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 60);
  const key = process.env.KLIPY_API_KEY;
  if (!q || !key) return NextResponse.json({ url: null });
  try {
    const api = new URL(`https://api.klipy.com/api/v1/${encodeURIComponent(key)}/gifs/search`);
    api.searchParams.set("q", q);
    api.searchParams.set("per_page", "12");
    api.searchParams.set("rating", "pg-13");
    const res = await fetch(api, { cf: { cacheTtl: 3600, cacheEverything: true } } as RequestInit);
    if (!res.ok) return NextResponse.json({ url: null });
    const body = (await res.json()) as { data?: { data?: unknown[] } };
    const items = Array.isArray(body.data?.data) ? body.data.data : [];
    const urls = items.map(pick).filter((u): u is string => Boolean(u));
    const url = urls.length ? urls[Math.floor(Math.random() * Math.min(urls.length, 6))] : null;
    return NextResponse.json(
      { url },
      { headers: { "Cache-Control": "public, max-age=300, s-maxage=300" } },
    );
  } catch {
    return NextResponse.json({ url: null });
  }
}

/** Finds a medium-size GIF or WebP link in one KLIPY result, whatever its exact shape. */
function pick(item: unknown): string | null {
  const found: string[] = [];
  const walk = (v: unknown, path: string) => {
    if (found.length > 40 || v === null || v === undefined) return;
    if (typeof v === "string") {
      if (/^https:\/\/[^\s]+\.(gif|webp)(\?|$)/i.test(v)) found.push(`${path} ${v}`);
      return;
    }
    if (typeof v === "object") {
      for (const [k, x] of Object.entries(v as Record<string, unknown>)) walk(x, `${path}/${k}`);
    }
  };
  walk(item, "");
  const rank = (s: string) =>
    (/\/md\//.test(s) ? 0 : /\/sm\//.test(s) ? 1 : /\/hd\//.test(s) ? 2 : 3) +
    (/\.gif/i.test(s) ? 0 : 0.5);
  found.sort((a, b) => rank(a) - rank(b));
  return found[0]?.split(" ")[1] ?? null;
}
