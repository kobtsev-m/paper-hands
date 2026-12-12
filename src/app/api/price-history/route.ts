import { NextResponse } from "next/server";
import { priceHistory } from "@/lib/data/history";
import { BASE58_ADDRESS } from "@/lib/solana/constants";

const RANGES = new Set([30, 90, 365, 1000]);

/** GET ?address=<mint>&days=30|90|365|1000 (1000 means as far back as CoinGecko has). */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const address = url.searchParams.get("address")?.trim() ?? "";
  if (!BASE58_ADDRESS.test(address)) {
    return NextResponse.json({ error: "Not a Solana token address." }, { status: 400 });
  }
  const asked = Number(url.searchParams.get("days") ?? 365);
  const days = RANGES.has(asked) ? asked : 365;
  const history = await priceHistory(address, days);
  return NextResponse.json(history, {
    headers: { "Cache-Control": "public, max-age=600, s-maxage=3600" },
  });
}
