import { NextResponse } from "next/server";
import { cg, worstSource } from "@/lib/coingecko/client";
import { SAMPLE_MARKETS, SAMPLE_ONCHAIN_PRICES } from "@/lib/coingecko/fixtures";
import type { CoinMarket, OnchainSimplePriceResponse } from "@/lib/coingecko/types";
import { BASE58_ADDRESS, DEMO_WALLET, MINT_TO_CG_ID, MINTS } from "@/lib/solana/constants";
import { getHoldings, type Holding } from "@/lib/solana/rpc";

const SAMPLE_HOLDINGS: Holding[] = [
  { mint: MINTS.WSOL, amount: 14.2 },
  { mint: MINTS.USDC, amount: 640 },
  { mint: MINTS.JUP, amount: 1800 },
  { mint: MINTS.BONK, amount: 52_000_000 },
  { mint: MINTS.WIF, amount: 420 },
];

export interface DigestLine {
  mint: string;
  symbol: string;
  name: string;
  image: string | null;
  amount: number;
  valueUsd: number | null;
  change7dPct: number | null;
  change24hPct: number | null;
  deltaUsd7d: number | null;
}

export async function GET(req: Request) {
  const owner = new URL(req.url).searchParams.get("owner")?.trim() ?? "";
  if (!BASE58_ADDRESS.test(owner)) {
    return NextResponse.json(
      { error: "That doesn't look like a Solana wallet address." },
      { status: 400 },
    );
  }

  let holdings: Holding[];
  let walletSource: "live" | "sample" = "live";
  if (owner === DEMO_WALLET) {
    holdings = SAMPLE_HOLDINGS;
    walletSource = "sample";
  } else {
    try {
      holdings = await getHoldings(owner);
    } catch {
      return NextResponse.json(
        { error: "Couldn't read that wallet from Solana right now. Try the demo wallet." },
        { status: 502 },
      );
    }
  }

  // Known tokens: /coins/markets gives 7d change. Long-tail tokens: onchain price endpoint.
  const knownIds = [...new Set(holdings.map((h) => MINT_TO_CG_ID[h.mint]).filter(Boolean))];
  const unknownMints = holdings
    .filter((h) => !MINT_TO_CG_ID[h.mint])
    .map((h) => h.mint)
    .slice(0, 30);

  const [markets, onchain] = await Promise.all([
    cg<CoinMarket[]>(
      "/coins/markets",
      { vs_currency: "usd", ids: knownIds.join(","), price_change_percentage: "24h,7d" },
      () => SAMPLE_MARKETS.filter((m) => knownIds.includes(m.id)),
    ),
    unknownMints.length
      ? cg<OnchainSimplePriceResponse>(
          `/onchain/simple/networks/solana/token_price/${unknownMints.join(",")}`,
          { include_24hr_price_change: "true" },
          () => SAMPLE_ONCHAIN_PRICES,
        )
      : Promise.resolve({ data: SAMPLE_ONCHAIN_PRICES, source: "live" as const }),
  ]);

  const byId = new Map(markets.data.map((m) => [m.id, m]));
  const prices = onchain.data.data.attributes;

  const lines: DigestLine[] = holdings.map((h) => {
    const m = byId.get(MINT_TO_CG_ID[h.mint] ?? "");
    if (m) {
      const value = h.amount * m.current_price;
      const c7 = m.price_change_percentage_7d_in_currency ?? null;
      return {
        mint: h.mint,
        symbol: m.symbol.toUpperCase(),
        name: m.name,
        image: m.image || null,
        amount: h.amount,
        valueUsd: value,
        change7dPct: c7,
        change24hPct: m.price_change_percentage_24h_in_currency ?? null,
        deltaUsd7d: c7 === null ? null : value - value / (1 + c7 / 100),
      };
    }
    const p = prices.token_prices[h.mint];
    const c24 = prices.h24_price_change_percentage?.[h.mint];
    return {
      mint: h.mint,
      symbol: `${h.mint.slice(0, 4)}…`,
      name: "Unlisted token",
      image: null,
      amount: h.amount,
      valueUsd: p ? h.amount * Number(p) : null,
      change7dPct: null,
      change24hPct: c24 ? Number(c24) : null,
      deltaUsd7d: null,
    };
  });

  lines.sort((a, b) => (b.valueUsd ?? -1) - (a.valueUsd ?? -1));
  const total = lines.reduce((s, l) => s + (l.valueUsd ?? 0), 0);
  const delta = lines.reduce((s, l) => s + (l.deltaUsd7d ?? 0), 0);
  const priced = lines.filter((l) => l.deltaUsd7d !== null);
  const best = [...priced].sort((a, b) => (b.deltaUsd7d ?? 0) - (a.deltaUsd7d ?? 0))[0];
  const worst = [...priced].sort((a, b) => (a.deltaUsd7d ?? 0) - (b.deltaUsd7d ?? 0))[0];
  const top = lines[0];

  const pct = (n: number) => `${n >= 0 ? "+" : ""}${n.toFixed(1)}%`;
  const money = (n: number) =>
    `${n < 0 ? "-" : ""}$${Math.abs(n).toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
  const weekStart = total - delta;

  const story: string[] = [
    `Your wallet is worth ${money(total)}, ${delta >= 0 ? "up" : "down"} ${money(Math.abs(delta))} (${pct(weekStart ? (delta / weekStart) * 100 : 0)}) since last week.`,
  ];
  if (best && (best.deltaUsd7d ?? 0) > 0)
    story.push(
      `${best.symbol} did the heavy lifting: ${pct(best.change7dPct ?? 0)} this week, adding ${money(best.deltaUsd7d ?? 0)}.`,
    );
  if (worst && (worst.deltaUsd7d ?? 0) < 0)
    story.push(
      `${worst.symbol} dragged: ${pct(worst.change7dPct ?? 0)}, costing you ${money(Math.abs(worst.deltaUsd7d ?? 0))}.`,
    );
  if (top?.valueUsd && total && top.valueUsd / total > 0.5)
    story.push(
      `Heads up: ${((top.valueUsd / total) * 100).toFixed(0)}% of your wallet is in ${top.symbol}, so it mostly moves with ${top.symbol}.`,
    );
  const stable = lines
    .filter((l) => l.mint === MINTS.USDC)
    .reduce((s, l) => s + (l.valueUsd ?? 0), 0);
  if (total)
    story.push(
      `${((stable / total) * 100).toFixed(0)}% is in dollars (USDC), which doesn't move with the market.`,
    );
  const unpriced = lines.filter((l) => l.valueUsd === null).length;
  if (unpriced)
    story.push(
      `${unpriced} token${unpriced > 1 ? "s have" : " has"} no market price, so ${unpriced > 1 ? "they're" : "it's"} not counted.`,
    );

  return NextResponse.json({
    source: worstSource(walletSource, markets.source, onchain.source),
    owner,
    totalUsd: total,
    deltaUsd7d: delta,
    story,
    lines,
  });
}
