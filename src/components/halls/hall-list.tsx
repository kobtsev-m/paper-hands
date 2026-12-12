import Link from "next/link";
import { CityButton, type CityFact } from "@/components/city/city-button";
import { Hover } from "@/components/ui/primitives";
import { TokenIcon } from "@/components/ui/token-icon";
import type { DealView, Hall, HallRow } from "@/lib/data/halls";
import { ago, amount, pct, price, short, usd } from "@/lib/utils/format";

function Who({ wallet, label }: { wallet: string; label: string | null }) {
  return (
    <Link href={`/wallet/${wallet}`} className="font-mono text-sm text-zinc-200 hover:text-gecko">
      {label ? (
        <>
          <span className="font-sans font-medium">{label}</span>{" "}
          <span className="text-zinc-500">{short(wallet)}</span>
        </>
      ) : (
        short(wallet)
      )}
    </Link>
  );
}

function story(kind: Hall, r: HallRow): string {
  const sym = r.symbol ?? "tokens";
  if (kind === "regret") {
    const atTop = (r.sell_amount ?? 0) * (r.ath_usd ?? 0);
    const today = (r.sell_amount ?? 0) * (r.price_usd ?? 0);
    const still = today > (r.sell_usd ?? 0) ? ` Even today they are worth ${usd(today)}.` : "";
    return `Bought at ${price(r.avg_buy_usd)}, sold ${amount(r.sell_amount)} ${sym} at ${price(r.avg_sell_usd)} for ${usd(r.sell_usd)}. At the ${sym} all-time high of ${price(r.ath_usd)}, those tokens were worth ${usd(atTop)}.${still}`;
  }
  if (kind === "joy") {
    return `Bought ${usd(r.buy_usd)} of ${sym}, sold for ${usd(r.sell_usd)}. Average buy ${price(r.avg_buy_usd)}, average sell ${price(r.avg_sell_usd)}.`;
  }
  const held = (r.balance ?? 0) * (r.price_usd ?? 0);
  return `Put ${usd(r.buy_usd)} into ${sym} at ${price(r.avg_buy_usd)} on average. Took out ${usd(r.sell_usd)}${held > 1 ? `, still holds ${usd(held)}` : ""}.`;
}

function facts(kind: Hall, r: HallRow): CityFact[] {
  if (kind === "regret") {
    return [
      { label: "Sold for", value: usd(r.sell_usd) },
      { label: "Took home", value: usd(r.realized_pnl_usd, { sign: true }), tone: "good" },
      { label: "Worth at the top", value: usd((r.sell_amount ?? 0) * (r.ath_usd ?? 0)) },
      { label: "Missed at the top", value: usd(r.score), tone: "bad" },
    ];
  }
  if (kind === "joy") {
    return [
      { label: "Put in", value: usd(r.buy_usd) },
      { label: "Took out", value: usd(r.sell_usd) },
      { label: "Average buy", value: price(r.avg_buy_usd) },
      { label: "Profit", value: usd(r.score, { sign: true }), tone: "good" },
    ];
  }
  const held = (r.balance ?? 0) * (r.price_usd ?? 0);
  return [
    { label: "Put in", value: usd(r.buy_usd) },
    { label: "Took out", value: usd(r.sell_usd) },
    { label: "Still holds", value: usd(held) },
    { label: "Lost", value: usd(Math.abs(r.score)), tone: "bad" },
  ];
}

const scoreHint: Record<Hall, string> = {
  regret:
    "What the tokens this wallet sold were worth at the all-time high, minus what it sold them for. Only wallets that sold at a profit and kept almost nothing count.",
  joy: "Profit already taken: what came out minus what went in on the tokens sold. CoinGecko's realized PnL.",
  bags: "Realized loss plus what the tokens still held are down today. CoinGecko's realized and unrealized PnL.",
};

const pill =
  "inline-flex items-center gap-1.5 rounded-full border border-zinc-700 px-2.5 py-1 text-xs text-zinc-300 hover:border-gecko hover:text-gecko focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gecko";

const scoreLabel: Record<Hall, string> = {
  regret: "missed at the top",
  joy: "profit",
  bags: "lost",
};

export function HallList({ kind, rows }: { kind: Hall; rows: HallRow[] }) {
  return (
    <ol className="divide-y divide-zinc-800 rounded-2xl border border-zinc-800 bg-zinc-900/60">
      {rows.map((r, i) => (
        <li
          key={`${r.token}-${r.wallet}`}
          className="hall-row flex flex-wrap gap-x-4 gap-y-3 p-4 sm:flex-nowrap"
        >
          <span className="w-6 shrink-0 pt-0.5 text-right text-sm text-zinc-500">{i + 1}</span>
          <div className="min-w-0 flex-1 basis-[calc(100%-2.5rem)] space-y-1 sm:basis-auto">
            <div className="flex flex-wrap items-center gap-2">
              <Who wallet={r.wallet} label={r.label} />
              <span className="text-zinc-600">on</span>
              <Link
                href={`/token/${r.token}`}
                className="flex items-center gap-1.5 hover:text-gecko"
              >
                <TokenIcon src={r.image} symbol={r.symbol} />
                <span className="text-sm font-medium">{r.symbol ?? short(r.token)}</span>
              </Link>
            </div>
            <p className="text-sm text-zinc-400">{story(kind, r)}</p>
          </div>
          <div className="ml-10 flex w-[calc(100%-2.5rem)] shrink-0 items-center justify-between gap-1.5 sm:ml-0 sm:w-auto sm:flex-col sm:items-end sm:justify-start sm:text-right">
            <div
              tabIndex={0}
              className="rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-gecko/60"
            >
              <Hover
                align="end"
                content={
                  <>
                    <p className="font-medium text-zinc-100">{scoreLabel[kind]}</p>
                    <p className="mt-1">{scoreHint[kind]}</p>
                    <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1">
                      {facts(kind, r).map((f) => (
                        <div key={f.label} className="contents">
                          <dt className="text-zinc-500">{f.label}</dt>
                          <dd
                            className={`text-right tabular-nums ${f.tone === "good" ? "text-emerald-300" : f.tone === "bad" ? "text-rose-300" : "text-zinc-200"}`}
                          >
                            {f.value}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </>
                }
              >
                <p
                  className={`text-lg font-semibold tabular-nums ${kind === "joy" ? "text-emerald-300" : "text-rose-300"}`}
                >
                  {usd(Math.abs(r.score))}
                </p>
                <p className="text-xs text-zinc-500 underline decoration-zinc-700 decoration-dotted underline-offset-4">
                  {scoreLabel[kind]}
                </p>
              </Hover>
            </div>
            <div className="flex gap-1.5">
              <Link
                href={`/s/${kind}/${r.wallet}/${r.token}`}
                className={pill}
                aria-label={`Share this ${r.symbol ?? "token"} trade`}
              >
                <svg
                  aria-hidden
                  viewBox="0 0 16 16"
                  className="h-3 w-3"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                >
                  <path
                    d="M8 2v8M4.5 5.5 8 2l3.5 3.5M3 9v4h10V9"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                Share
              </Link>
              <CityButton
                token={r.token}
                wallet={r.wallet}
                symbol={r.symbol}
                facts={facts(kind, r)}
              />
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}

function dealStory(d: DealView): string {
  const sym = d.symbol ?? "tokens";
  const verb = d.kind === "sell" ? "Sold" : "Bought";
  return `${verb} ${usd(d.volume_usd)} of ${sym} at ${price(d.price_usd)} ${ago(d.ts)}. Now ${price(d.price_now)} (${pct(d.change_pct)}).`;
}

function dealVerdict(d: DealView): string {
  if (d.kind === "sell") return d.outcome_usd >= 0 ? "dodged" : "left on the table";
  return d.outcome_usd >= 0 ? "up since" : "down since";
}

export function DealList({ rows }: { rows: DealView[] }) {
  return (
    <ol className="divide-y divide-zinc-800 rounded-2xl border border-zinc-800 bg-zinc-900/60">
      {rows.map((d) => (
        <li key={d.tx} className="flex gap-4 p-4">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              {d.wallet ? <Who wallet={d.wallet} label={null} /> : null}
              <span
                className={`rounded-full px-2 py-0.5 text-xs ${d.kind === "sell" ? "bg-rose-500/15 text-rose-300" : "bg-emerald-500/15 text-emerald-300"}`}
              >
                {d.kind === "sell" ? "Sell" : "Buy"}
              </span>
              <Link
                href={`/token/${d.token}`}
                className="flex items-center gap-1.5 hover:text-gecko"
              >
                <TokenIcon src={d.image} symbol={d.symbol} />
                <span className="text-sm font-medium">{d.symbol ?? short(d.token)}</span>
              </Link>
            </div>
            <p className="text-sm text-zinc-400">{dealStory(d)}</p>
          </div>
          <div className="shrink-0 text-right">
            <p
              className={`text-lg font-semibold tabular-nums ${d.outcome_usd >= 0 ? "text-emerald-300" : "text-rose-300"}`}
            >
              {usd(d.outcome_usd, { sign: true })}
            </p>
            <p className="text-xs text-zinc-500">{dealVerdict(d)}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}
