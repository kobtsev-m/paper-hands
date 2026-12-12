import type { ReactNode } from "react";

export function SourceBadge({ source }: { source?: "live" | "sample" }) {
  if (!source) return null;
  return source === "live" ? (
    <span className="inline-block shrink-0 whitespace-nowrap rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs text-emerald-300">
      Live data
    </span>
  ) : (
    <span
      className="inline-block shrink-0 whitespace-nowrap rounded-full bg-amber-500/15 px-2 py-0.5 text-xs text-amber-300"
      title="No API key set, so these are bundled sample numbers, not market data."
    >
      Sample data
    </span>
  );
}

/** CoinGecko attribution, required wherever their data is shown. */
export function Attribution() {
  return (
    <p className="text-xs text-zinc-500">
      Price and onchain data by{" "}
      <a
        className="text-gecko underline-offset-2 hover:underline"
        href="https://www.coingecko.com"
        target="_blank"
        rel="noreferrer"
      >
        CoinGecko
      </a>
    </p>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5 ${className}`}>
      {children}
    </div>
  );
}

export function PageHeader({ kicker, title, sub }: { kicker: string; title: string; sub: string }) {
  return (
    <header className="space-y-2">
      <p className="text-sm font-medium text-gecko">{kicker}</p>
      <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
      <p className="max-w-xl text-zinc-400">{sub}</p>
    </header>
  );
}

export const inputCls =
  "w-full rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-3 text-sm outline-none focus:border-gecko";
export const buttonCls =
  "rounded-xl bg-gecko px-4 py-3 text-sm font-semibold text-zinc-950 transition hover:brightness-110 disabled:opacity-50";
export const ghostCls =
  "rounded-xl border border-zinc-700 px-3 py-2 text-xs text-zinc-300 transition hover:border-zinc-500";
