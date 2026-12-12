import { NextResponse } from "next/server";
import { assess } from "@/lib/analysis/risk";
import { cg, worstSource } from "@/lib/coingecko/client";
import { sampleTokenFor } from "@/lib/coingecko/fixtures";
import type { OnchainTokenInfoResponse, OnchainTokenResponse } from "@/lib/coingecko/types";
import { BASE58_ADDRESS, MINTS } from "@/lib/solana/constants";
import { getMintInfo } from "@/lib/solana/rpc";

const num = (v: string | number | null | undefined) =>
  v === null || v === undefined || v === "" ? null : Number(v);

export async function GET(req: Request) {
  const address = new URL(req.url).searchParams.get("address")?.trim() ?? "";
  if (!BASE58_ADDRESS.test(address)) {
    return NextResponse.json(
      { error: "That doesn't look like a Solana token address." },
      { status: 400 },
    );
  }

  const [token, info, mint] = await Promise.all([
    cg<OnchainTokenResponse>(
      `/onchain/networks/solana/tokens/${address}`,
      { include: "top_pools" },
      () => sampleTokenFor(address).token,
    ),
    cg<OnchainTokenInfoResponse>(
      `/onchain/networks/solana/tokens/${address}/info`,
      {},
      () => sampleTokenFor(address).info,
      300,
    ),
    // Onchain truth from Solana itself. Falls back to CoinGecko's copy of the same fields.
    getMintInfo(address).catch(() => null),
  ]);

  const a = token.data.data.attributes;
  const i = info.data.data.attributes;
  const topPool = token.data.included?.find((x) => x.type === "pool")?.attributes;
  const created = topPool?.pool_created_at ? Date.parse(topPool.pool_created_at) : null;
  const isStablecoin =
    address === MINTS.USDC ||
    address === MINTS.USDT ||
    (i.categories ?? []).some((c) => /stablecoin/i.test(c));

  const report = assess({
    symbol: a.symbol,
    liquidityUsd: num(a.total_reserve_in_usd),
    volume24Usd: num(a.volume_usd?.h24),
    change24Pct: num(topPool?.price_change_percentage?.h24),
    poolAgeDays: created ? (Date.now() - created) / 86_400_000 : null,
    gtScore: num(i.gt_score),
    top10Pct: num(i.holders?.distribution_percentage?.top_10),
    holders: num(i.holders?.count),
    mintAuthority: mint ? mint.mintAuthority : (i.mint_authority ?? null),
    freezeAuthority: mint ? mint.freezeAuthority : (i.freeze_authority ?? null),
    isStablecoin,
  });

  return NextResponse.json({
    source: worstSource(token.source, info.source),
    solanaSource: mint ? "live" : "unavailable",
    isStablecoin,
    token: {
      address,
      name: a.name,
      symbol: a.symbol,
      image: a.image_url ?? null,
      priceUsd: num(a.price_usd),
      fdvUsd: num(a.fdv_usd),
      liquidityUsd: num(a.total_reserve_in_usd),
      volume24Usd: num(a.volume_usd?.h24),
      topPool: topPool?.name ?? null,
    },
    ...report,
  });
}
