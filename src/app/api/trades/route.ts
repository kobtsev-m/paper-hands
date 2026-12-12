import { NextResponse } from "next/server";
import { tokenTrades } from "@/lib/data/trades";
import { BASE58_ADDRESS } from "@/lib/solana/constants";

/** GET ?token=<mint>: the top traders' averages, for dating their trades on the price chart. */
export async function GET(req: Request) {
  const token = new URL(req.url).searchParams.get("token")?.trim() ?? "";
  if (!BASE58_ADDRESS.test(token)) {
    return NextResponse.json({ error: "Not a Solana token address." }, { status: 400 });
  }
  return NextResponse.json(
    { trades: await tokenTrades(token) },
    { headers: { "Cache-Control": "public, max-age=60" } },
  );
}
