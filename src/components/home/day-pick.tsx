import Link from "next/link";
import { Hover } from "@/components/ui/primitives";
import { TokenIcon } from "@/components/ui/token-icon";
import type { DayPick } from "@/lib/data/halls";
import { ago, pct, price, short, usd } from "@/lib/utils/format";

/**
 * Paper hand of the day as one compact strip, so the halls stay in view on load. The full story
 * (prices and how it was picked) opens on hover or focus.
 */
export function PaperHandOfDay({ pick }: { pick: DayPick }) {
  const sym = pick.symbol ? `$${pick.symbol.replace(/^\$/, "")}` : "this token";
  return (
    <section className="card-rise rounded-2xl border border-rose-900/50 bg-gradient-to-r from-rose-950/60 via-zinc-950 to-zinc-950 px-4 py-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <span className="inline-flex shrink-0 items-center gap-2 font-medium text-rose-200">
          <span className="relative flex size-2">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-rose-400 opacity-60" />
            <span className="relative inline-flex size-2 rounded-full bg-rose-400" />
          </span>
          Paper hand of the day
        </span>

        <div
          tabIndex={0}
          className="min-w-0 flex-1 basis-full rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-gecko/60 sm:basis-0"
        >
          <Hover
            width="w-full sm:w-80"
            content={
              <>
                <p className="font-medium text-zinc-100">
                  Sold at {price(pick.price_usd)}, now {price(pick.price_now)} (
                  {pct(pick.change_pct)})
                </p>
                <p className="mt-1">
                  The sale from the last {pick.days === 1 ? "24 hours" : `${pick.days} days`} of
                  trades over $1k that looks worst at today's price. Counted at today's price, so it
                  moves with the market. Data from CoinGecko.
                </p>
              </>
            }
          >
            <p className="flex min-w-0 items-center gap-2 text-zinc-300">
              <TokenIcon src={pick.image} symbol={pick.symbol} />
              <span className="min-w-0">
                <span className="font-mono">{pick.wallet ? short(pick.wallet) : "A wallet"}</span>{" "}
                sold {usd(pick.volume_usd)} of {sym} {ago(pick.ts)}.{" "}
                <span className="sm:whitespace-nowrap">
                  <span className="font-semibold tabular-nums text-rose-300">
                    {usd(-pick.outcome_usd)}
                  </span>{" "}
                  left on the table
                </span>
              </span>
            </p>
          </Hover>
        </div>

        <div className="flex shrink-0 gap-2">
          <Link
            href={`/token/${pick.token}`}
            className="rounded-lg border border-zinc-700 px-2.5 py-1 text-xs text-zinc-200 transition hover:border-zinc-500"
          >
            Open {sym}
          </Link>
          {pick.wallet ? (
            <Link
              href={`/me?wallet=${pick.wallet}`}
              className="rounded-lg border border-zinc-700 px-2.5 py-1 text-xs text-zinc-200 transition hover:border-zinc-500"
            >
              Wallet stats
            </Link>
          ) : null}
        </div>
      </div>
    </section>
  );
}
