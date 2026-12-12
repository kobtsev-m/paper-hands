import Link from "next/link";
import { Suspense } from "react";
import { BoardSkeleton, WalletBoard } from "@/components/boards/boards";
import { Card, ghostCls, PageHeader, StatCard } from "@/components/ui/primitives";
import { type PaperScore, paperTier } from "@/lib/analysis/paper-score";
import { exampleWallets } from "@/lib/data/examples";
import { type MyToken, myStats } from "@/lib/data/my-stats";
import { chainOf, networkName } from "@/lib/utils/address";
import { ago, pct, price, short, usd } from "@/lib/utils/format";
import { WalletPicker } from "./wallet-picker";

export const dynamic = "force-dynamic";

function line(t: MyToken): string {
  const total = t.realized + (t.unrealized ?? 0);
  return `${t.symbol || short(t.address)}: in ${usd(t.buyUsd)} at ${price(t.avgBuy)}, out ${usd(t.sellUsd)}${t.avgSell ? ` at ${price(t.avgSell)}` : ""}. ${usd(total, { sign: true })} so far.`;
}

/** The paper hands score as a big number with a bar, plus what it is made of. */
function PaperScoreCard({ p }: { p: PaperScore }) {
  const hue = p.score < 15 ? "bg-emerald-400" : p.score < 40 ? "bg-amber-300" : "bg-rose-400";
  const text =
    p.score < 15 ? "text-emerald-300" : p.score < 40 ? "text-amber-200" : "text-rose-300";
  return (
    <Card>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div>
          <p className="text-xs text-zinc-500">Paper hands score</p>
          <p className="mt-1 flex items-baseline gap-2">
            <span className={`text-4xl font-bold tabular-nums ${text}`}>{p.score}</span>
            <span className="text-lg text-zinc-500">/100</span>
            <span className="ml-1 text-sm font-medium text-zinc-200">{paperTier(p.score)}</span>
          </p>
        </div>
        <p className="max-w-sm text-sm text-zinc-400">
          It got {usd(p.got)} for {p.tokens === 1 ? "the token" : `${p.tokens} tokens`} it sold. At
          today's price those tokens are worth {usd(p.worth)}.
        </p>
      </div>
      <div className="mt-4 h-2 overflow-hidden rounded-full bg-zinc-800">
        <div
          className={`h-full rounded-full ${hue}`}
          style={{ width: `${Math.max(2, p.score)}%` }}
        />
      </div>
      <p className="mt-2 text-xs text-zinc-500">
        Share of today's value that went missing by selling. 0 means every sale got at least today's
        price, 100 means it sold for almost nothing. Tokens with no price today are left out.
      </p>
    </Card>
  );
}

export default async function MePage({
  searchParams,
}: {
  searchParams: Promise<{ wallet?: string }>;
}) {
  const { wallet: raw } = await searchParams;
  const wallet = raw?.trim();
  const valid = wallet && chainOf(wallet) ? wallet : undefined;
  const [s, examples] = await Promise.all([
    valid ? myStats(valid) : null,
    exampleWallets().catch(() => []),
  ]);

  return (
    <>
      <PageHeader
        kicker="Any wallet"
        title="Wallet stats"
        sub="Paste any wallet, yours or someone else's, on Solana or an EVM chain like Ethereum, Base or Arbitrum. You see its wins and regrets at today's prices."
      />
      <WalletPicker initial={wallet} examples={examples}>
        {valid ? null : (
          <Suspense fallback={<BoardSkeleton />}>
            <WalletBoard />
          </Suspense>
        )}
      </WalletPicker>

      <div className="me-results space-y-8">
        {wallet && !valid ? (
          <p className="text-sm text-rose-300">
            That doesn't look like a Solana or EVM wallet address.
          </p>
        ) : null}

        {valid && !s ? (
          <Card>
            <p className="text-sm text-zinc-400">
              CoinGecko couldn't load this wallet right now. Try again in a minute.
            </p>
          </Card>
        ) : null}

        {s && s.tokens === 0 ? (
          <Card>
            <p className="text-sm text-zinc-400">
              No token trades found for {short(s.wallet)}. Gas tokens and stablecoins don't count
              here.
            </p>
          </Card>
        ) : null}

        {s && s.tokens > 0 ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-mono text-sm text-zinc-400">{short(s.wallet)}</p>
              <Link href={`/s/wallet/${s.wallet}`} className={ghostCls}>
                Make a share card
              </Link>
            </div>
            {s.paper ? <PaperScoreCard p={s.paper} /> : null}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <StatCard
                label="Profit taken"
                hint="Realized PnL from CoinGecko: what came out of the tokens this wallet sold, minus what it paid for them."
                value={usd(s.realized, { sign: true })}
                tone={s.realized >= 0 ? "text-emerald-300" : "text-rose-300"}
              />
              <StatCard
                label="On paper"
                hint="Unrealized PnL: what the tokens still held are up or down at today's price."
                value={usd(s.unrealized, { sign: true })}
                tone={s.unrealized >= 0 ? "text-emerald-300" : "text-rose-300"}
              />
              <StatCard
                label="Win rate"
                hint="Share of sold tokens that ended with a realized profit. Tokens never sold are left out."
                value={s.winRate === null ? "n/a" : `${Math.round(s.winRate * 100)}%`}
                sub={`${s.wins} of ${s.closed} tokens sold at a profit`}
              />
              <StatCard
                label="Sold too early"
                hint="For each token sold, the sold amount times today's price, minus what it was sold for. Counted only where today's price is higher."
                align="end"
                value={usd(s.missed)}
                sub="What this wallet sold is worth this much more today"
                tone={s.missed > 0 ? "text-rose-300" : ""}
              />
            </div>

            {s.chain === "solana" && s.compare ? (
              <Card>
                <h2 className="font-semibold">
                  Compared with {s.compare.wallets.toLocaleString("en-US")} Solana traders
                </h2>
                <ul className="mt-2 space-y-1 text-sm text-zinc-300">
                  {s.compare.winRateBeats !== null ? (
                    <li>
                      This wallet's win rate is better than {s.compare.winRateBeats}% of them.
                    </li>
                  ) : null}
                  <li>It took more profit than {s.compare.realizedBeats}% of them.</li>
                </ul>
                <p className="mt-2 text-xs text-zinc-500">
                  Traders seen making large trades on the tokens in the{" "}
                  <Link href="/" className="text-gecko hover:underline">
                    halls
                  </Link>
                  , measured the same way. Trading bots left out.
                </p>
              </Card>
            ) : null}

            <div className="grid gap-3 sm:grid-cols-2">
              {s.best ? (
                <Card>
                  <p className="text-xs text-emerald-300">Best call</p>
                  <p className="mt-1 text-sm text-zinc-300">{line(s.best)}</p>
                </Card>
              ) : null}
              {s.worst ? (
                <Card>
                  <p className="text-xs text-rose-300">Worst call</p>
                  <p className="mt-1 text-sm text-zinc-300">{line(s.worst)}</p>
                </Card>
              ) : null}
            </div>

            <ol className="divide-y divide-zinc-800 rounded-2xl border border-zinc-800 bg-zinc-900/60">
              {s.rows.slice(0, 30).map((t) => (
                <li
                  key={`${t.network}:${t.address}`}
                  className="flex items-center gap-3 p-4 text-sm"
                >
                  {t.network === "solana" ? (
                    <Link
                      href={`/token/${t.address}`}
                      className="w-24 truncate font-medium hover:text-gecko"
                    >
                      {t.symbol || short(t.address)}
                    </Link>
                  ) : (
                    <span className="w-24 truncate font-medium">
                      {t.symbol || short(t.address)}
                      <span className="block text-[11px] font-normal text-zinc-500">
                        {networkName(t.network)}
                      </span>
                    </span>
                  )}
                  <span className="flex-1 text-zinc-400">
                    In {usd(t.buyUsd)}, out {usd(t.sellUsd)}
                    {t.missed !== null && t.missed > 0
                      ? `. Sold tokens now worth ${usd(t.missed)} more`
                      : t.priceNow && t.avgSell
                        ? `. Price since the average sell: ${pct(((t.priceNow - t.avgSell) / t.avgSell) * 100)}`
                        : ""}
                  </span>
                  <span className="tabular-nums">
                    {usd(t.realized + (t.unrealized ?? 0), { sign: true })}
                  </span>
                </li>
              ))}
            </ol>
            {s.chain === "evm" ? (
              <Card>
                <h2 className="font-semibold">Across EVM chains</h2>
                {s.networks.length > 0 ? (
                  <ul className="mt-2 flex flex-wrap gap-2 text-sm">
                    {s.networks.map((n) => (
                      <li
                        key={n.network}
                        className="rounded-full border border-zinc-800 bg-zinc-950 px-3 py-1 text-zinc-300"
                      >
                        {networkName(n.network)}: {n.tokens} tokens,{" "}
                        <span className={n.realized >= 0 ? "text-emerald-300" : "text-rose-300"}>
                          {usd(n.realized, { sign: true })}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : null}
                <p className="mt-2 text-xs text-zinc-500">
                  The halls, token pages and 3D city cover Solana only, because CoinGecko's top
                  trader data is Solana only. EVM wallets get these stats, not a ranking.
                </p>
              </Card>
            ) : null}
            <p className="text-xs text-zinc-500">
              Wallet data from CoinGecko, read {ago(s.checkedAt)}.
            </p>
          </>
        ) : null}
      </div>
    </>
  );
}
