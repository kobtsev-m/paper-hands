import Link from "next/link";
import type { HallRow } from "@/lib/data/halls";
import { usd } from "@/lib/utils/format";

/**
 * The paper hands story as one animated price line: a trader sells on a small bump, the price
 * then runs to its all-time high. Numbers come from the current #1 in the Hall of Regret.
 * Pure SVG and CSS, so it costs nothing to load, and it stands still for reduced motion.
 */
export function Hero({ top }: { top: HallRow | null }) {
  const sym = top?.symbol ? `$${top.symbol.replace(/^\$/, "")}` : "a token";
  const sold = top ? usd(top.sell_usd) : "$2.1k";
  const atTop = top ? usd((top.sell_amount ?? 0) * (top.ath_usd ?? 0)) : "$148k";
  const line =
    "M 10 200 C 60 196, 90 170, 130 160 S 175 132, 190 140 S 230 172, 260 168 S 330 120, 370 90 S 430 30, 470 34 S 520 70, 540 96 S 575 110, 590 118";

  return (
    <header className="relative overflow-hidden rounded-3xl border border-zinc-800 bg-zinc-950">
      <div className="hero-grid pointer-events-none absolute inset-0" aria-hidden />
      <div className="relative grid items-center gap-5 p-5 sm:px-8 sm:py-6 md:grid-cols-[1fr_1.1fr]">
        <div className="space-y-4">
          <p className="text-sm font-medium text-gecko">
            CoinGecko onchain data, real Solana wallets
          </p>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
            Every trade has a story.
          </h1>
          <p className="max-w-md text-zinc-400">
            See who sold too early and who cashed out big, check a token before you buy, and see how
            any wallet stacks up.
          </p>
          <div className="flex flex-wrap gap-2">
            <Link
              href="#halls"
              className="rounded-xl bg-gecko px-4 py-2.5 text-sm font-semibold text-zinc-950 transition hover:brightness-110"
            >
              See the halls
            </Link>
            <Link
              href="/token-check"
              className="rounded-xl border border-zinc-700 px-4 py-2.5 text-sm text-zinc-200 transition hover:border-zinc-500"
            >
              Check a token
            </Link>
          </div>
        </div>

        <figure className="relative">
          <svg
            viewBox="0 0 600 240"
            className="h-auto max-h-52 w-full"
            role="img"
            aria-label={`Someone sold ${sym} for ${sold}. At the all-time high, the same tokens were worth ${atTop}.`}
          >
            <defs>
              <linearGradient id="hero-stroke" x1="0" x2="1">
                <stop offset="0" stopColor="#8dc63f" />
                <stop offset="1" stopColor="#6ee7b7" />
              </linearGradient>
              <linearGradient id="hero-fill" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor="#8dc63f" stopOpacity="0.18" />
                <stop offset="1" stopColor="#8dc63f" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path
              d={`${line} L 590 240 L 10 240 Z`}
              fill="url(#hero-fill)"
              className="hero-ghost"
            />
            <path
              d={line}
              pathLength={1}
              fill="none"
              stroke="url(#hero-stroke)"
              strokeWidth="3"
              strokeLinecap="round"
              className="hero-line"
            />
            <path
              d="M 190 140 L 470 34"
              pathLength={1}
              fill="none"
              stroke="#fda4af"
              strokeWidth="1.5"
              className="hero-ghost"
            />

            <g className="hero-sold">
              <circle cx="190" cy="140" r="9" fill="#fda4af" className="hero-pulse" />
              <circle cx="190" cy="140" r="5" fill="#fda4af" />
            </g>
            <g className="hero-tag-sold">
              <rect
                x="128"
                y="176"
                width="124"
                height="44"
                rx="10"
                fill="#18181b"
                stroke="#3f3f46"
              />
              <text x="190" y="194" textAnchor="middle" fill="#a1a1aa" fontSize="11">
                Sold {sym}
              </text>
              <text
                x="190"
                y="211"
                textAnchor="middle"
                fill="#fda4af"
                fontSize="14"
                fontWeight="600"
              >
                {sold}
              </text>
            </g>

            <g className="hero-top">
              <circle cx="470" cy="34" r="9" fill="#6ee7b7" className="hero-pulse" />
              <circle cx="470" cy="34" r="5" fill="#6ee7b7" />
            </g>
            <g className="hero-tag-top">
              <rect x="330" y="8" width="118" height="44" rx="10" fill="#18181b" stroke="#3f3f46" />
              <text x="389" y="26" textAnchor="middle" fill="#a1a1aa" fontSize="11">
                Worth at the top
              </text>
              <text
                x="389"
                y="43"
                textAnchor="middle"
                fill="#6ee7b7"
                fontSize="14"
                fontWeight="600"
              >
                {atTop}
              </text>
            </g>
          </svg>
          {top ? (
            <figcaption className="mt-2 flex items-center justify-end gap-3 text-xs text-zinc-500">
              <span>#1 in the Hall of Regret right now</span>
              <Link href="/s/home" className="text-gecko hover:underline">
                Share it
              </Link>
            </figcaption>
          ) : null}
        </figure>
      </div>
    </header>
  );
}
