"use client";

import { useState } from "react";
import { Attribution, buttonCls, Card, ghostCls, inputCls, SourceBadge } from "@/components/ui";
import { WalletButton } from "@/components/WalletButton";
import { DEMO_WALLET } from "@/lib/solana/constants";

interface Line {
  mint: string;
  symbol: string;
  name: string;
  amount: number;
  valueUsd: number | null;
  change7dPct: number | null;
  deltaUsd7d: number | null;
}
interface DigestData {
  source: "live" | "sample";
  totalUsd: number;
  deltaUsd7d: number;
  story: string[];
  lines: Line[];
}

const usd = (n: number | null) =>
  n === null
    ? "n/a"
    : n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

export function Digest() {
  const [owner, setOwner] = useState("");
  const [data, setData] = useState<DigestData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function load(addr: string) {
    setOwner(addr);
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/digest?owner=${encodeURIComponent(addr)}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Something went wrong");
      setData(json);
    } catch (e) {
      setData(null);
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  const total = data?.totalUsd ?? 0;

  return (
    <div className="space-y-6">
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          load(owner);
        }}
      >
        <input
          className={inputCls}
          placeholder="Wallet address"
          value={owner}
          onChange={(e) => setOwner(e.target.value)}
        />
        <button type="submit" className={buttonCls} disabled={!owner || loading}>
          {loading ? "Reading…" : "Show my week"}
        </button>
      </form>
      <div className="flex flex-wrap items-center gap-2">
        <WalletButton onAddress={load} />
        <button type="button" className={ghostCls} onClick={() => load(DEMO_WALLET)}>
          Try a demo wallet
        </button>
      </div>

      {error && <p className="text-sm text-rose-300">{error}</p>}

      {data && (
        <>
          <Card>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm text-zinc-400">This week</p>
                <p className="text-4xl font-semibold">{usd(data.totalUsd)}</p>
                <p className={data.deltaUsd7d >= 0 ? "text-emerald-300" : "text-rose-300"}>
                  {data.deltaUsd7d >= 0 ? "▲" : "▼"} {usd(Math.abs(data.deltaUsd7d))} vs 7 days ago
                </p>
              </div>
              <SourceBadge source={data.source} />
            </div>
            <ul className="mt-5 space-y-2 text-zinc-200">
              {data.story.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          </Card>

          <div className="space-y-2">
            {data.lines.map((l) => {
              const share = l.valueUsd && total ? (l.valueUsd / total) * 100 : 0;
              return (
                <div key={l.mint} className="rounded-xl border border-zinc-800 p-3">
                  <div className="flex items-center justify-between text-sm">
                    <span>
                      <span className="font-medium">{l.symbol}</span>{" "}
                      <span className="text-zinc-500">
                        {l.amount.toLocaleString("en-US", { maximumFractionDigits: 2 })}
                      </span>
                    </span>
                    <span className="flex gap-4">
                      <span
                        className={(l.change7dPct ?? 0) >= 0 ? "text-emerald-300" : "text-rose-300"}
                      >
                        {l.change7dPct === null
                          ? ""
                          : `${l.change7dPct >= 0 ? "+" : ""}${l.change7dPct.toFixed(1)}% 7d`}
                      </span>
                      <span className="w-20 text-right">{usd(l.valueUsd)}</span>
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 rounded-full bg-zinc-800">
                    <div className="h-1.5 rounded-full bg-gecko" style={{ width: `${share}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
          <p className="text-xs text-zinc-500">
            Balances read from Solana. Change is price change only; a full build adds real profit
            and loss from your swap history.
          </p>
        </>
      )}
      <Attribution />
    </div>
  );
}
