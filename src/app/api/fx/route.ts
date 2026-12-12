import { NextResponse } from "next/server";
import { cg } from "@/lib/coingecko/client";
import { SAMPLE_FX } from "@/lib/coingecko/fixtures";
import type { SimplePriceResponse } from "@/lib/coingecko/types";

import { CURRENCIES } from "@/lib/currencies";

export async function GET(req: Request) {
  const vs = (new URL(req.url).searchParams.get("vs") ?? "thb").toLowerCase();
  if (!(CURRENCIES as readonly string[]).includes(vs)) {
    return NextResponse.json({ error: "Unsupported currency" }, { status: 400 });
  }
  const r = await cg<SimplePriceResponse>(
    "/simple/price",
    { ids: "solana,usd-coin", vs_currencies: vs, include_last_updated_at: "true" },
    () => SAMPLE_FX,
    30,
  );
  return NextResponse.json({
    source: r.source,
    vs,
    solana: r.data.solana?.[vs] ?? null,
    usdc: r.data["usd-coin"]?.[vs] ?? null,
    at: new Date().toISOString(),
  });
}
