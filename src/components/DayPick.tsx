import Link from "next/link";
import { TokenIcon } from "@/components/token-icon";
import type { DayPick } from "@/lib/data/halls";
import { ago, pct, price, short, usd } from "@/lib/format";

/** Paper hand of the day: the recent sale that looks worst at today's price. */
export function PaperHandOfDay({ pick }: { pick: DayPick }) {
  const sym = pick.symbol ? `$${pick.symbol.replace(/^\$/, "")}` : "this token";
  const today = new Date().toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
  return (
    <section className="card-rise relative overflow-hidden rounded-3xl border border-rose-900/50 bg-gradient-to-br from-rose-950/50 via-zinc-950 to-zinc-950 p-5 sm:p-6">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        <span className="inline-flex items-center gap-2 font-medium text-rose-200">
          <span className="relative flex size-2">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-rose-400 opacity-60" />
            <span className="relative inline-flex size-2 rounded-full bg-rose-400" />
          </span>
          Paper hand of the day
        </span>
        <span className="text-zinc-500">{today}</span>
      </div>

      <div className="mt-4 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div className="min-w-0 space-y-2">
          <p className="flex items-center gap-2 text-zinc-300">
            <TokenIcon src={pick.image} symbol={pick.symbol} />
            <span>
              <span className="font-mono">{pick.wallet ? short(pick.wallet) : "A wallet"}</span>{" "}
              sold {usd(pick.volume_usd)} of {sym} {ago(pick.ts)}
            </span>
          </p>
          <p className="text-4xl font-bold tabular-nums tracking-tight text-rose-300 sm:text-5xl">
            {usd(-pick.outcome_usd)}
          </p>
          <p className="max-w-xl text-sm text-zinc-400">
            Left on the table so far. It sold at {price(pick.price_usd)}, and {sym} is at{" "}
            {price(pick.price_now)} now ({pct(pick.change_pct)}). Counted at today's price, so it
            moves with the market.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <Link
            href={`/token/${pick.token}`}
            className="rounded-xl border border-zinc-700 px-3 py-2 text-xs text-zinc-200 transition hover:border-zinc-500"
          >
            Open {sym}
          </Link>
          {pick.wallet ? (
            <Link
              href={`/me?wallet=${pick.wallet}`}
              className="rounded-xl border border-zinc-700 px-3 py-2 text-xs text-zinc-200 transition hover:border-zinc-500"
            >
              Wallet stats
            </Link>
          ) : null}
        </div>
      </div>
      <p className="mt-3 text-xs text-zinc-500">
        The sale from the last {pick.days === 1 ? "24 hours" : `${pick.days} days`} of trades over
        $1k that looks worst at today's price. Data from CoinGecko.
      </p>
    </section>
  );
}
