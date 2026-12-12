import { PickButton, WatchButton } from "@/components/Pick";
import { TokenIcon } from "@/components/token-icon";
import { Skeleton } from "@/components/ui";
import { riskBoard, signalBoard, walletBoard } from "@/lib/data/boards";
import { pct, short, usd } from "@/lib/format";
import type { Level } from "@/lib/risk";

const verdict: Record<Level, { text: string; cls: string; dot: string }> = {
  good: { text: "Looks fine", cls: "text-emerald-300", dot: "bg-emerald-400" },
  warn: { text: "Be careful", cls: "text-amber-300", dot: "bg-amber-400" },
  bad: { text: "Red flags", cls: "text-rose-300", dot: "bg-rose-400" },
};

function BoardHead({ title, sub }: { title: string; sub: string }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
      <h2 className="text-sm font-semibold text-zinc-200">{title}</h2>
      <p className="text-xs text-zinc-500">{sub}</p>
    </div>
  );
}

export function BoardSkeleton({ rows = 6, grid = true }: { rows?: number; grid?: boolean }) {
  return (
    <div className="space-y-3 pt-2">
      <Skeleton className="h-4 w-48 rounded-md" />
      <div className={grid ? "grid gap-2 sm:grid-cols-2 lg:grid-cols-3" : "space-y-2"}>
        {Array.from({ length: rows }, (_, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: static placeholders
          <Skeleton key={i} className={grid ? "h-[68px]" : "h-14"} />
        ))}
      </div>
    </div>
  );
}

const cardCls =
  "flex w-full items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-900/40 p-3 text-left transition hover:border-zinc-600 hover:bg-zinc-900";

/** Before you buy: a quick read on the biggest tracked tokens. A click runs the full check. */
export async function RiskBoard() {
  const cards = await riskBoard().catch(() => []);
  if (cards.length === 0) return null;
  return (
    <section className="space-y-3 pt-2">
      <BoardHead
        title="Quick read on popular tokens"
        sub="Pools, holders and mint rights from CoinGecko. Tap one for the full check."
      />
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((c) => (
          <PickButton key={c.address} value={c.address} className={cardCls}>
            <TokenIcon src={c.image} symbol={c.symbol} />
            <span className="min-w-0 flex-1">
              <span className="flex items-center justify-between gap-2">
                <span className="font-medium">{c.symbol}</span>
                <span
                  className={`flex items-center gap-1.5 text-xs font-medium ${verdict[c.verdict].cls}`}
                >
                  <span className={`size-2 rounded-full ${verdict[c.verdict].dot}`} />
                  {verdict[c.verdict].text}
                </span>
              </span>
              <span className="mt-0.5 flex items-center justify-between gap-2 text-xs text-zinc-400">
                <span className="truncate">{c.reason}</span>
                {c.change24 !== null ? (
                  <span
                    className={`shrink-0 tabular-nums ${c.change24 < 0 ? "text-rose-300" : "text-zinc-500"}`}
                  >
                    {pct(c.change24, 1)}
                  </span>
                ) : null}
              </span>
            </span>
          </PickButton>
        ))}
      </div>
    </section>
  );
}

/** Rug alert: the loudest warning signs across tracked tokens, each one tap from the watchlist. */
export async function SignalBoard() {
  const rows = await signalBoard().catch(() => []);
  return (
    <section className="space-y-3 pt-4">
      <BoardHead
        title="Warning signs right now"
        sub="Across the tokens we track, from CoinGecko pools and big trades in the last 24 hours."
      />
      {rows.length === 0 ? (
        <p className="rounded-xl border border-zinc-800 p-4 text-sm text-zinc-400">
          Nothing unusual across tracked tokens right now.
        </p>
      ) : (
        <ul className="space-y-2">
          {rows.map((r) => (
            <li
              key={r.address}
              className="flex items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-900/40 p-3"
            >
              <TokenIcon src={r.image} symbol={r.symbol} />
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2 text-sm font-medium">
                  {r.symbol}
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] ${
                      r.level === "danger"
                        ? "bg-rose-500/15 text-rose-300"
                        : "bg-amber-500/15 text-amber-300"
                    }`}
                  >
                    {r.level === "danger" ? "Warning signs" : "Keep an eye on it"}
                  </span>
                </p>
                <p className="mt-0.5 text-xs text-zinc-400">{r.text}</p>
              </div>
              <WatchButton address={r.address} symbol={r.symbol} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Wallet stats: wallets that sold far too early, and wallets that got out well. */
export async function WalletBoard() {
  const cards = await walletBoard().catch(() => []);
  if (cards.length === 0) return null;
  return (
    <section className="space-y-3 pt-2">
      <BoardHead
        title="Wallets worth a look"
        sub="Scores from the tokens we track. Tap one for its full stats."
      />
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((c) => {
          const tone =
            c.score < 15 ? "text-emerald-300" : c.score < 40 ? "text-amber-200" : "text-rose-300";
          return (
            <PickButton key={c.wallet} value={c.wallet} className={cardCls}>
              <span className={`w-12 shrink-0 text-center text-2xl font-bold tabular-nums ${tone}`}>
                {c.score}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-2">
                  <span className="font-mono text-sm">{short(c.wallet)}</span>
                  <span className={`text-xs font-medium ${tone}`}>{c.tier}</span>
                </span>
                <span className="mt-0.5 block truncate text-xs text-zinc-400">
                  {c.score >= 40
                    ? `Sold for ${usd(c.got)}, worth ${usd(c.worth)} today`
                    : c.score === 0
                      ? `Took ${usd(c.realized)} profit, sold above today's price`
                      : `Took ${usd(c.realized)} profit`}
                </span>
              </span>
            </PickButton>
          );
        })}
      </div>
    </section>
  );
}
