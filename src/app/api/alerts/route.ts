import { NextResponse } from "next/server";
import { checkToken } from "@/lib/data/alerts";
import { BASE58_ADDRESS } from "@/lib/solana/constants";

export const dynamic = "force-dynamic";

/** GET /api/alerts?tokens=mint1,mint2 (up to 8): Rug alert signals for a watchlist. */
export async function GET(req: Request) {
  const raw = new URL(req.url).searchParams.get("tokens") ?? "";
  const tokens = [...new Set(raw.split(",").map((s) => s.trim()))]
    .filter((t) => BASE58_ADDRESS.test(t))
    .slice(0, 8);
  if (!tokens.length) return NextResponse.json({ alerts: [] });
  const alerts = await Promise.all(tokens.map(checkToken));
  return NextResponse.json({ alerts });
}
