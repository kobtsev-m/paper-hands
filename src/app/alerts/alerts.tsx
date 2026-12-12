"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ChipIcon, chipCls } from "@/components/ui/example-chip";
import { buttonCls, Card, ghostCls, inputCls, Skeleton, Spinner } from "@/components/ui/primitives";
import { TokenIcon } from "@/components/ui/token-icon";
import type { AlertLevel, TokenAlert } from "@/lib/data/alerts";
import type { ExampleToken } from "@/lib/data/examples";
import { useWatchlist } from "@/lib/wallet/watchlist";

const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

const badge: Record<AlertLevel, { text: string; cls: string }> = {
  ok: { text: "Looks calm", cls: "bg-emerald-500/15 text-emerald-300" },
  watch: { text: "Keep an eye on it", cls: "bg-amber-500/15 text-amber-300" },
  danger: { text: "Warning signs", cls: "bg-rose-500/15 text-rose-300" },
};
const dot: Record<AlertLevel, string> = {
  ok: "bg-emerald-400",
  watch: "bg-amber-400",
  danger: "bg-rose-400",
};

const REFRESH_MS = 5 * 60 * 1000;

export function Alerts({ examples }: { examples: ExampleToken[] }) {
  const { list, ready, add, remove } = useWatchlist();
  const [input, setInput] = useState("");
  const [alerts, setAlerts] = useState<TokenAlert[]>([]);
  const [loading, setLoading] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const [checkedAt, setCheckedAt] = useState<number | null>(null);
  const key = list.map((w) => w.address).join(",");

  useEffect(() => {
    if (!key) {
      setAlerts([]);
      return;
    }
    let stop = false;
    const load = async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/alerts?tokens=${key}`);
        const json = (await res.json()) as { alerts: TokenAlert[] };
        if (!stop) {
          setAlerts(json.alerts);
          setCheckedAt(Date.now());
        }
      } finally {
        if (!stop) setLoading(false);
      }
    };
    void load();
    const timer = setInterval(load, REFRESH_MS);
    return () => {
      stop = true;
      clearInterval(timer);
    };
  }, [key]);

  const byAddress = new Map(alerts.map((a) => [a.address, a]));
  const watched = new Set(list.map((w) => w.address));
  const suggestions = examples.filter((x) => !watched.has(x.address));
  // True while a token that was just added is still being checked for the first time.
  const adding = loading && list.some((w) => !byAddress.has(w.address));

  return (
    <div className="space-y-4">
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const a = input.trim();
          if (BASE58.test(a)) {
            add({ address: a, symbol: null });
            setInput("");
            setInvalid(false);
          } else if (a) {
            setInvalid(true);
          }
        }}
      >
        <input
          className={inputCls}
          value={input}
          onChange={(e) => {
            setInput(e.target.value);
            setInvalid(false);
          }}
          placeholder="Paste a Solana token address to watch"
        />
        <button
          type="submit"
          disabled={adding}
          aria-busy={adding}
          className={`${buttonCls} inline-flex shrink-0 items-center gap-2 whitespace-nowrap`}
        >
          {adding ? <Spinner /> : null}
          {adding ? "Checking" : "Watch"}
        </button>
      </form>
      {invalid ? (
        <p className="text-sm text-rose-300">
          That doesn't look like a Solana token address. Paste the mint address of the token.
        </p>
      ) : null}

      {ready && list.length < 8 && suggestions.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {suggestions.map((x) => (
            <button
              key={x.address}
              type="button"
              className={chipCls()}
              onClick={() => add({ address: x.address, symbol: x.symbol })}
            >
              <ChipIcon src={x.image} text={x.symbol} />
              {x.symbol}
              <span className="text-zinc-500">+</span>
            </button>
          ))}
        </div>
      ) : null}

      {ready && list.length === 0 ? (
        <Card>
          <p className="text-sm text-zinc-400">
            Nothing on your watchlist yet. Tap a coin above, paste a token you hold, or open any
            token from the{" "}
            <Link href="/" className="text-gecko hover:underline">
              halls
            </Link>{" "}
            and tap Watch.
          </p>
        </Card>
      ) : null}

      {list.map((w) => {
        const a = byAddress.get(w.address);
        return (
          <Card key={w.address}>
            <div className="flex items-center gap-3">
              <TokenIcon src={a?.image ?? null} symbol={a?.symbol ?? w.symbol} />
              <Link href={`/token/${w.address}`} className="font-semibold hover:text-gecko">
                {a?.symbol ?? w.symbol ?? `${w.address.slice(0, 4)}…${w.address.slice(-4)}`}
              </Link>
              {a ? (
                <span className={`rounded-full px-2 py-0.5 text-xs ${badge[a.level].cls}`}>
                  {badge[a.level].text}
                </span>
              ) : loading ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-zinc-800 px-2 py-0.5 text-xs text-zinc-300">
                  <Spinner className="h-3 w-3 text-gecko" />
                  Checking
                </span>
              ) : null}
              <button
                type="button"
                className={`${ghostCls} ml-auto`}
                onClick={() => remove(w.address)}
              >
                Remove
              </button>
            </div>
            {a ? (
              <ul className="mt-3 space-y-1.5">
                {a.signals.map((s) => (
                  <li key={s.text} className="flex gap-2 text-sm text-zinc-300">
                    <span className={`mt-1.5 size-2 shrink-0 rounded-full ${dot[s.level]}`} />
                    {s.text}
                  </li>
                ))}
              </ul>
            ) : loading ? (
              <div role="status" aria-label="Checking this token" className="mt-3 space-y-2">
                <Skeleton className="h-4 w-3/4 rounded-md" />
                <Skeleton className="h-4 w-2/3 rounded-md" />
                <Skeleton className="h-4 w-1/2 rounded-md" />
              </div>
            ) : null}
          </Card>
        );
      })}

      {checkedAt ? (
        <p className="text-xs text-zinc-500">
          Checked {new Date(checkedAt).toLocaleTimeString()}. Rechecks every 5 minutes while this
          page is open.
        </p>
      ) : null}
    </div>
  );
}
