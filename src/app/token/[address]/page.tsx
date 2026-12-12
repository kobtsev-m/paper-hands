import Link from "next/link";
import { notFound } from "next/navigation";
import { PriceChart } from "@/components/chart/price-chart";
import { LazyCity } from "@/components/city/lazy-city";
import { DealList, HallList } from "@/components/halls/hall-list";
import { WatchButton } from "@/components/token/watch-button";
import { buttonCls, Card, EstimateNote, ghostCls, StatCard } from "@/components/ui/primitives";
import { TokenIcon } from "@/components/ui/token-icon";
import { tokenCity } from "@/lib/data/city";
import { hall, recentDeals, tokenRow } from "@/lib/data/halls";
import { tokenTrades } from "@/lib/data/trades";
import { BASE58_ADDRESS } from "@/lib/solana/constants";
import { ago, pct, price, short, usd } from "@/lib/utils/format";

export const dynamic = "force-dynamic";

export default async function TokenPage({ params }: { params: Promise<{ address: string }> }) {
  const { address } = await params;
  if (!BASE58_ADDRESS.test(address)) notFound();
  const [t, regret, joy, deals, city, trades] = await Promise.all([
    tokenRow(address),
    hall("regret", address, 5),
    hall("joy", address, 5),
    recentDeals(address, 10),
    tokenCity(address),
    tokenTrades(address),
  ]);
  const fromAth = t?.ath_usd && t.price_usd ? ((t.price_usd - t.ath_usd) / t.ath_usd) * 100 : null;

  return (
    <>
      <header className="flex items-center gap-3">
        <TokenIcon src={t?.image ?? null} symbol={t?.symbol ?? null} />
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {t?.name ?? short(address)}{" "}
            {t?.symbol ? <span className="text-zinc-500">{t.symbol}</span> : null}
          </h1>
          <p className="break-all font-mono text-xs text-zinc-500">{address}</p>
        </div>
      </header>

      {t ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Card>
            <p className="text-xs text-zinc-500">Price</p>
            <p className="text-lg font-semibold">{price(t.price_usd)}</p>
            <p className="text-xs text-zinc-500">{pct(t.change_24h_pct, 1)} in 24h</p>
          </Card>
          <StatCard
            label="From all-time high"
            value={pct(fromAth)}
            sub={`ATH ${price(t.ath_usd)}`}
            hint="How far today's price is from the highest price CoinGecko has recorded for this token. The Hall of Regret prices every sell against this high."
          />
          <StatCard
            label="Liquidity"
            value={usd(t.liquidity_usd)}
            hint="Money sitting in this token's trading pools. Low liquidity means a big sell moves the price a lot."
          />
          <StatCard
            label="24h volume"
            value={usd(t.volume_24h_usd)}
            align="end"
            hint="Value of all trades in this token over the last 24 hours, across its pools."
          />
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <Link href={`/token-check?address=${address}`} className={buttonCls}>
          Check this token before you buy
        </Link>
        <WatchButton address={address} symbol={t?.symbol ?? null} />
        {regret.length ? (
          <Link href={`/s/token/${address}`} className={ghostCls}>
            Share the biggest paper hands
          </Link>
        ) : null}
      </div>

      <section className="space-y-3">
        <div>
          <h2 className="font-semibold">
            {trades.length ? "When the top traders bought and sold" : "Price history"}
          </h2>
          {trades.length ? (
            <>
              <p className="text-sm text-zinc-400">
                Each line runs from a trader's buy to their sell. Hover or tap one to see the dates,
                the money, and how it ranks against the others.
              </p>
              <EstimateNote className="mt-2" align="start" />
            </>
          ) : null}
        </div>
        <PriceChart
          address={address}
          symbol={t?.symbol ?? null}
          trades={trades.length ? trades : undefined}
          ranges={!trades.length}
          height={300}
        />
      </section>

      {city && city.towers.length > 3 ? (
        <section className="space-y-3">
          <div>
            <h2 className="font-semibold">Every top trader, as a city</h2>
            <p className="text-sm text-zinc-400">
              One tower per trader. Hover or tap a tower for the numbers, click it to open the
              wallet.
            </p>
          </div>
          <LazyCity city={city} />
        </section>
      ) : null}

      {regret.length ? (
        <section className="space-y-2">
          <h2 className="font-semibold">Sold too early</h2>
          <HallList kind="regret" rows={regret} />
        </section>
      ) : null}
      {joy.length ? (
        <section className="space-y-2">
          <h2 className="font-semibold">Biggest wins</h2>
          <HallList kind="joy" rows={joy} />
        </section>
      ) : null}
      {deals.length ? (
        <section className="space-y-2">
          <h2 className="font-semibold">Recent big trades</h2>
          <DealList rows={deals} />
        </section>
      ) : null}
      {!t ? (
        <Card>
          <p className="text-sm text-zinc-400">
            We don't track this token's traders yet. The check above still works for any Solana
            token.
          </p>
        </Card>
      ) : (
        <p className="text-xs text-zinc-500">
          Traders updated {ago(t.traders_at)}.{t.note ? ` ${t.note}.` : ""}
        </p>
      )}
    </>
  );
}
