import Link from "next/link";
import { notFound } from "next/navigation";
import { WalletTimeline } from "@/components/chart/WalletTimeline";
import { LazyCity } from "@/components/city/LazyCity";
import { TokenIcon } from "@/components/token-icon";
import { Attribution, Card } from "@/components/ui";
import { walletCity } from "@/lib/data/city";
import { walletRows } from "@/lib/data/halls";
import { walletTrades } from "@/lib/data/trades";
import { price, short, usd } from "@/lib/format";
import { BASE58_ADDRESS } from "@/lib/solana/constants";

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
    return s + (m > 0 ? m : 0);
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
            <Card>
              <p className="text-xs text-zinc-500">Realized</p>
              <p className="text-xl font-semibold tabular-nums">{usd(realized, { sign: true })}</p>
            </Card>
            <Card>
              <p className="text-xs text-zinc-500">On paper</p>
              <p className="text-xl font-semibold tabular-nums">
                {usd(unrealized, { sign: true })}
              </p>
            </Card>
            <Card>
              <p className="text-xs text-zinc-500">Missed by selling</p>
              <p
                className={`text-xl font-semibold tabular-nums ${missed > 0 ? "text-rose-300" : "text-zinc-300"}`}
              >
                {usd(missed)}
              </p>
            </Card>
          </div>
          {trades.length ? (
            <section className="space-y-2">
              <h2 className="font-semibold">When this wallet was in each token</h2>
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
      <Attribution />
    </>
  );
}
