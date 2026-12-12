import Link from "next/link";
import { Card, PageHeader } from "@/components/ui";
import { chainOf, networkName } from "@/lib/address";
import { type MyToken, myStats } from "@/lib/data/mystats";
import { ago, pct, price, short, usd } from "@/lib/format";
import { WalletPicker } from "./WalletPicker";

export const dynamic = "force-dynamic";

function Stat({
  label,
  value,
  sub,
  tone,
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: string;
}) {
  return (
    <Card>
      <p className="text-xs text-zinc-500">{label}</p>
      <p className={`text-xl font-semibold tabular-nums ${tone ?? ""}`}>{value}</p>
      {sub ? <p className="mt-1 text-xs text-zinc-500">{sub}</p> : null}
    </Card>
  );
}

function line(t: MyToken): string {
  const total = t.realized + (t.unrealized ?? 0);
  return `${t.symbol || short(t.address)}: in ${usd(t.buyUsd)} at ${price(t.avgBuy)}, out ${usd(t.sellUsd)}${t.avgSell ? ` at ${price(t.avgSell)}` : ""}. ${usd(total, { sign: true })} so far.`;
}

export default async function MePage({
  searchParams,
}: {
  searchParams: Promise<{ wallet?: string }>;
}) {
  const { wallet: raw } = await searchParams;
  const wallet = raw?.trim();
  const valid = wallet && chainOf(wallet) ? wallet : undefined;
  const s = valid ? await myStats(valid) : null;

  return (
    <>
      <PageHeader
        kicker="Any wallet"
        title="Wallet stats"
        sub="Paste any wallet, yours or someone else's, on Solana or an EVM chain like Ethereum, Base or Arbitrum. You see its wins and regrets at today's prices."
      />
      <WalletPicker initial={wallet} />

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
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat
              label="Profit taken"
              value={usd(s.realized, { sign: true })}
              tone={s.realized >= 0 ? "text-emerald-300" : "text-rose-300"}
            />
            <Stat
              label="On paper"
              value={usd(s.unrealized, { sign: true })}
              tone={s.unrealized >= 0 ? "text-emerald-300" : "text-rose-300"}
            />
            <Stat
              label="Win rate"
              value={s.winRate === null ? "n/a" : `${Math.round(s.winRate * 100)}%`}
              sub={`${s.wins} of ${s.closed} tokens sold at a profit`}
            />
            <Stat
              label="Sold too early"
              value={usd(s.missed)}
              sub="What this wallet sold is worth this much more today"
              tone="text-rose-300"
            />
          </div>

          {s.chain === "solana" && s.compare ? (
            <Card>
              <h2 className="font-semibold">
                Compared with {s.compare.wallets.toLocaleString("en-US")} Solana traders
              </h2>
              <ul className="mt-2 space-y-1 text-sm text-zinc-300">
                {s.compare.winRateBeats !== null ? (
                  <li>This wallet's win rate is better than {s.compare.winRateBeats}% of them.</li>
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
              <li key={`${t.network}:${t.address}`} className="flex items-center gap-3 p-4 text-sm">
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
                The halls, token pages and 3D city cover Solana only, because CoinGecko's top trader
                data is Solana only. EVM wallets get these stats, not a ranking.
              </p>
            </Card>
          ) : null}
          <p className="text-xs text-zinc-500">
            Wallet data from CoinGecko, read {ago(s.checkedAt)}.
          </p>
        </>
      ) : null}
    </>
  );
}
