import type { CSSProperties, ReactNode } from "react";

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

/** A small spinning ring for buttons and inline waits. Inherits the text color. */
export function Spinner({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={`inline-block shrink-0 animate-spin rounded-full border-2 border-current border-r-transparent ${className}`}
    />
  );
}

/** A grey placeholder block that pulses while results load. */
export function Skeleton({ className = "" }: { className?: string }) {
  return <div aria-hidden className={`animate-pulse rounded-2xl bg-zinc-800/60 ${className}`} />;
}

/** Placeholder cards in the shape of a results page, with a line saying what is loading. */
export function ResultsSkeleton({ label, cards = 4 }: { label: string; cards?: number }) {
  return (
    <div role="status" aria-live="polite" className="space-y-3">
      <p className="flex items-center gap-2 text-sm text-zinc-400">
        <Spinner className="h-3.5 w-3.5 text-gecko" />
        {label}
      </p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {Array.from({ length: cards }, (_, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: static placeholders
          <Skeleton key={i} className="h-24" />
        ))}
      </div>
      <Skeleton className="h-28" />
      <Skeleton className="h-40" />
    </div>
  );
}

export const inputCls =
  "w-full rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-3 text-sm outline-none focus:border-gecko";
export const buttonCls =
  "rounded-xl bg-gecko px-4 py-3 text-sm font-semibold text-zinc-950 transition hover:brightness-110 disabled:opacity-50";
export const ghostCls =
  "rounded-xl border border-zinc-700 px-3 py-2 text-xs text-zinc-300 transition hover:border-zinc-500";

const SIDE = {
  bottom: "top-full mt-2",
  top: "bottom-full mb-2",
} as const;
const ALIGN = {
  start: "left-0",
  end: "right-0",
  center: "left-1/2 -translate-x-1/2",
} as const;

/**
 * A window that opens on hover (after a short delay) or keyboard focus. Pure CSS, so it works in
 * server components. The trigger should be focusable when it carries information.
 */
export function Hover({
  children,
  content,
  side = "bottom",
  align = "start",
  className = "",
  width = "w-72",
}: {
  children: ReactNode;
  content: ReactNode;
  side?: keyof typeof SIDE;
  align?: keyof typeof ALIGN;
  className?: string;
  width?: string;
}) {
  const origin = `${side === "bottom" ? "top" : "bottom"} ${align === "start" ? "left" : align === "end" ? "right" : "center"}`;
  return (
    <div className={`hc relative ${className}`}>
      {children}
      <div
        role="tooltip"
        className={`hc-panel ${SIDE[side]} ${ALIGN[align]} ${width} max-w-[calc(100vw-2rem)] rounded-xl border border-zinc-700/80 bg-zinc-900/95 p-3 text-left text-xs text-zinc-300 shadow-2xl shadow-black/50 backdrop-blur`}
        style={
          {
            "--hc-origin": origin,
            "--hc-shift": side === "bottom" ? "4px" : "-4px",
          } as CSSProperties
        }
      >
        {content}
      </div>
    </div>
  );
}

/** A headline number with a hover window that says what it means and where it comes from. */
export function StatCard({
  label,
  value,
  sub,
  tone = "",
  hint,
  align = "start",
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: string;
  hint?: ReactNode;
  align?: keyof typeof ALIGN;
}) {
  const body = (
    <Card className={`h-full ${hint ? "transition-colors hover:border-zinc-600" : ""}`}>
      <p className="flex items-center gap-1 text-xs text-zinc-500">
        {label}
        {hint ? (
          <span aria-hidden className="text-zinc-600">
            ⓘ
          </span>
        ) : null}
      </p>
      <p className={`text-xl font-semibold tabular-nums ${tone}`}>{value}</p>
      {sub ? <p className="mt-1 text-xs text-zinc-500">{sub}</p> : null}
    </Card>
  );
  if (!hint) return body;
  return (
    <div
      tabIndex={0}
      className="rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-gecko/60"
    >
      {/* On a phone the window stays within its own card, so it never spills off the screen. */}
      <Hover content={hint} align={align} className="h-full" width="w-full sm:w-72">
        {body}
      </Hover>
    </div>
  );
}

/** Says that trade dates are placed from average prices, with the reason on hover. */
export function EstimateNote({
  className = "",
  align = "end",
}: {
  className?: string;
  align?: keyof typeof ALIGN;
}) {
  return (
    <div
      tabIndex={0}
      className={`inline-block rounded-full outline-none focus-visible:ring-2 focus-visible:ring-gecko/60 ${className}`}
    >
      <Hover
        width="w-80"
        align={align}
        content={
          <>
            <p className="font-medium text-zinc-100">How trade dates are estimated</p>
            <p className="mt-1">
              CoinGecko reports each wallet's average buy and sell price, not the date of every
              trade. Paper Hands places each trade on the days the price matched those averages, so
              dates are close but not exact. The dollar amounts are CoinGecko's own numbers.
            </p>
          </>
        }
      >
        <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/25 bg-amber-400/10 px-2.5 py-1 text-xs text-amber-200">
          <span aria-hidden>≈</span> Dates estimated from average prices
        </span>
      </Hover>
    </div>
  );
}
