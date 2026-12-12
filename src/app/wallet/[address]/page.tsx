import Link from "next/link";
import { notFound } from "next/navigation";
import { WalletTimeline } from "@/components/chart/wallet-timeline";
import { LazyCity } from "@/components/city/lazy-city";
import { Card, EstimateNote, StatCard } from "@/components/ui/primitives";
import { TokenIcon } from "@/components/ui/token-icon";
import { walletCity } from "@/lib/data/city";
import { walletRows } from "@/lib/data/halls";
import { walletTrades } from "@/lib/data/trades";
import { BASE58_ADDRESS } from "@/lib/solana/constants";
import { price, short, usd } from "@/lib/utils/format";

export const dynamic = "force-dynamic";

export default async function WalletPage({ params }: { params: Promise<{ address: string }> }) {
  const { address } = await params;
  if (!BASE58_ADDRESS.test(address)) notFound();
  const [rows, city, trades] = await Promise.all([
    walletRows(address),
    walletCity(address),
    walletTrades(address),
  ]);
  const label = rows.find((r) => r.label)?.label ?? null;
  const realized = rows.reduce((s, r) => s + (r.realized_pnl_usd ?? 0), 0);
  const unrealized = rows.reduce((s, r) => s + (r.unrealized_pnl_usd ?? 0), 0);
  const missed = rows.reduce((s, r) => {
    const m = (r.sell_amount ?? 0) * (r.price_usd ?? 0) - (r.sell_usd ?? 0);
    return s + Math.max(m, 0);
  }, 0);

  return (
    <>
      <header className="space-y-2">
        <p className="text-sm font-medium text-gecko">Wallet</p>
        <h1 className="text-2xl font-semibold tracking-tight">
          {label ?? <span className="font-mono">{short(address)}</span>}
        </h1>
        <p className="break-all font-mono text-xs text-zinc-500">
          {address} ·{" "}
          <a
            className="text-gecko hover:underline"
            href={`https://solscan.io/account/${address}`}
            target="_blank"
            rel="noreferrer"
          >
            Solscan
          </a>{" "}
          ·{" "}
          <Link className="text-gecko hover:underline" href={`/me?wallet=${address}`}>
            Full record and comparison
          </Link>
        </p>
      </header>

      {rows.length === 0 ? (
        <Card>
          <p className="text-sm text-zinc-400">
            This wallet isn't among the top traders of the tokens we track yet.
          </p>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-3">
            <StatCard
              label="Realized"
              value={usd(realized, { sign: true })}
              hint="Profit or loss already taken on the tokens we track for this wallet, from CoinGecko's realized PnL."
            />
            <StatCard
              label="On paper"
              value={usd(unrealized, { sign: true })}
              hint="What the tokens this wallet still holds are up or down at today's price."
            />
            <StatCard
              label="Missed by selling"
              value={usd(missed)}
              tone={missed > 0 ? "text-rose-300" : "text-zinc-300"}
              align="end"
              hint="What the tokens it sold would be worth at today's price, minus what it got for them. Counted only where the price went up after the sale."
            />
          </div>
          {trades.length ? (
            <section className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-semibold">When this wallet was in each token</h2>
                <EstimateNote />
              </div>
              <WalletTimeline trades={trades} />
            </section>
          ) : null}
          {city && city.towers.length > 1 ? <LazyCity city={city} height={380} /> : null}
          <ol className="divide-y divide-zinc-800 rounded-2xl border border-zinc-800 bg-zinc-900/60">
            {rows.map((r) => (
              <li key={r.token} className="flex items-center gap-3 p-4 text-sm">
                <TokenIcon src={r.image} symbol={r.symbol} />
                <Link href={`/token/${r.token}`} className="w-20 font-medium hover:text-gecko">
                  {r.symbol ?? short(r.token)}
                </Link>
                <span className="flex-1 text-zinc-400">
                  In {usd(r.buy_usd)} at {price(r.avg_buy_usd)}, out {usd(r.sell_usd)} at{" "}
                  {price(r.avg_sell_usd)}
                </span>
                <span className="tabular-nums">
                  {usd((r.realized_pnl_usd ?? 0) + (r.unrealized_pnl_usd ?? 0), { sign: true })}
                </span>
              </li>
            ))}
          </ol>
        </>
      )}
    </>
  );
}
