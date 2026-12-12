"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import { PickProvider } from "@/components/boards/pick";
import { PriceChart } from "@/components/chart/price-chart";
import { ChipIcon, chipCls } from "@/components/ui/example-chip";
import {
  buttonCls,
  Card,
  ghostCls,
  inputCls,
  Skeleton,
  SourceBadge,
  Spinner,
} from "@/components/ui/primitives";
import { WalletButton } from "@/components/wallet/wallet-button";
import type { Check, Level } from "@/lib/analysis/risk";
import type { ExampleToken } from "@/lib/data/examples";
import { MINTS } from "@/lib/solana/constants";

interface Report {
  source: "live" | "sample";
  solanaSource: "live" | "unavailable";
  isStablecoin?: boolean;
  token: {
    address: string;
    name: string;
    symbol: string;
    priceUsd: number | null;
    liquidityUsd: number | null;
    volume24Usd: number | null;
    topPool: string | null;
  };
  verdict: Level;
  headline: string;
  checks: Check[];
}

const tone: Record<Level, string> = {
  good: "border-emerald-500/40 bg-emerald-500/10 text-emerald-200",
  warn: "border-amber-500/40 bg-amber-500/10 text-amber-200",
  bad: "border-rose-500/40 bg-rose-500/10 text-rose-200",
};
const dot: Record<Level, string> = {
  good: "bg-emerald-400",
  warn: "bg-amber-400",
  bad: "bg-rose-400",
};

const fmt = (n: number | null, opts: Intl.NumberFormatOptions = {}) =>
  n === null ? "n/a" : n.toLocaleString("en-US", { style: "currency", currency: "USD", ...opts });

export function TokenCheck({
  initial,
  examples,
  idle,
}: {
  initial?: string;
  examples: ExampleToken[];
  /** Shown under the form until the first check, so the page isn't empty. */
  idle?: ReactNode;
}) {
  const [address, setAddress] = useState(initial ?? "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [holdings, setHoldings] = useState<Array<{ mint: string; symbol: string }>>([]);

  async function check(addr: string) {
    setAddress(addr);
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/token-check?address=${encodeURIComponent(addr)}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Something went wrong");
      setReport(json);
    } catch (e) {
      setReport(null);
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  const started = useRef(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: run once for a token passed in the URL
  useEffect(() => {
    if (initial && !started.current) {
      started.current = true;
      void check(initial);
    }
  }, [initial]);

  async function loadWallet(owner: string) {
    const res = await fetch(`/api/digest?owner=${owner}`);
    const json = await res.json();
    if (res.ok) {
      setHoldings(
        (json.lines as Array<{ mint: string; symbol: string }>).filter(
          (l) => l.mint !== MINTS.WSOL,
        ),
      );
    }
  }

  return (
    <PickProvider onPick={check}>
      <div className="space-y-6">
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            check(address);
          }}
        >
          <input
            className={inputCls}
            placeholder="Token address, e.g. DezXAZ8z7P…"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
          />
          <button
            type="submit"
            className={`${buttonCls} inline-flex shrink-0 items-center gap-2 whitespace-nowrap`}
            disabled={!address || loading}
            aria-busy={loading}
          >
            {loading ? <Spinner /> : null}
            {loading ? "Checking" : "Check"}
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-2 text-sm">
          <WalletButton onAddress={loadWallet} chains={["solana"]} />
          {examples.map((x) => (
            <button
              key={x.address}
              type="button"
              className={chipCls(
                loading ? address === x.address : report?.token.address === x.address,
              )}
              disabled={loading}
              onClick={() => check(x.address)}
            >
              {loading && address === x.address ? (
                <Spinner className="h-4 w-4 text-gecko" />
              ) : (
                <ChipIcon src={x.image} text={x.symbol} />
              )}
              {x.symbol}
            </button>
          ))}
        </div>

        {holdings.length > 0 && (
          <div className="flex flex-wrap gap-2 text-sm">
            <span className="text-zinc-500">In your wallet:</span>
            {holdings.map((h) => (
              <button key={h.mint} type="button" className={ghostCls} onClick={() => check(h.mint)}>
                {h.symbol}
              </button>
            ))}
          </div>
        )}

        {error && <p className="text-sm text-rose-300">{error}</p>}

        {loading ? (
          <div role="status" aria-live="polite" className="space-y-4">
            <p className="flex items-center gap-2 text-sm text-zinc-400">
              <Spinner className="h-3.5 w-3.5 text-gecko" />
              Checking liquidity, holders and the mint on Solana
            </p>
            <Skeleton className="h-28" />
            <Skeleton className="h-64" />
            <div className="space-y-2">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-12" />
              ))}
            </div>
          </div>
        ) : null}

        {!report && !loading ? idle : null}

        {report && !loading && (
          <div className="space-y-4">
            <Card className={tone[report.verdict]}>
              <div className="flex items-start justify-between gap-3">
                <h2 className="text-xl font-semibold">{report.headline}</h2>
                <span className="mt-1">
                  <SourceBadge source={report.source} />
                </span>
              </div>
              <p className="mt-2 text-sm opacity-80">
                {report.token.name} · {fmt(report.token.priceUsd, { maximumSignificantDigits: 4 })}{" "}
                · liquidity {fmt(report.token.liquidityUsd, { notation: "compact" })} · 24h volume{" "}
                {fmt(report.token.volume24Usd, { notation: "compact" })}
              </p>
            </Card>

            <section className="space-y-2">
              <h3 className="text-sm font-semibold text-zinc-200">
                {report.isStablecoin
                  ? `${report.token.symbol} against the dollar`
                  : `${report.token.symbol} price over time`}
              </h3>
              <PriceChart
                key={report.token.address}
                address={report.token.address}
                symbol={report.token.symbol}
                stable={report.isStablecoin}
                ranges
                height={240}
              />
            </section>

            <ul className="space-y-2">
              {report.checks.map((c) => (
                <li key={c.title} className="flex gap-3 rounded-xl border border-zinc-800 p-4">
                  <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${dot[c.level]}`} />
                  <div>
                    <p className="font-medium">{c.title}</p>
                    <p className="text-sm text-zinc-400">{c.detail}</p>
                  </div>
                </li>
              ))}
            </ul>

            <p className="text-xs text-zinc-500">
              Mint and freeze authority{" "}
              {report.solanaSource === "live"
                ? "read directly from Solana."
                : "taken from CoinGecko (Solana RPC unavailable)."}{" "}
              This is information, not financial advice.
            </p>
          </div>
        )}
      </div>
    </PickProvider>
  );
}
