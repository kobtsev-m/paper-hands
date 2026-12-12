"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { PriceChart } from "@/components/chart/price-chart";
import type { City } from "@/lib/data/city";
import { short } from "@/lib/utils/format";
import { CityPlaceholder, preloadCity, TraderCity } from "./lazy-city";

const cache = new Map<string, Promise<City | null>>();

function loadCity(token: string): Promise<City | null> {
  let p = cache.get(token);
  if (!p) {
    p = fetch(`/api/city?token=${token}`)
      .then((r) => (r.ok ? (r.json() as Promise<City>) : null))
      .catch(() => null);
    cache.set(token, p);
  }
  return p;
}

export interface CityFact {
  label: string;
  value: string;
  tone?: "good" | "bad";
}

/**
 * The "3D" button on a hall row. Hovering it fetches the data and the three.js chunk, so the
 * sheet opens with the city already loaded. The sheet is a native modal dialog: focus is trapped,
 * Escape closes it, and the page behind stays put.
 */
export function CityButton({
  token,
  wallet,
  symbol,
  facts,
}: {
  token: string;
  wallet: string;
  symbol: string | null;
  facts: CityFact[];
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);
  const [city, setCity] = useState<City | null | undefined>(undefined);

  const warm = () => {
    preloadCity();
    void loadCity(token);
  };

  useEffect(() => {
    if (!open) return;
    let live = true;
    loadCity(token).then((c) => {
      if (live) setCity(c);
    });
    dialog.current?.showModal();
    return () => {
      live = false;
    };
  }, [open, token]);

  const close = () => dialog.current?.close();
  const sym = symbol ?? short(token);

  return (
    <>
      <button
        type="button"
        onPointerEnter={warm}
        onFocus={warm}
        onClick={() => {
          setMounted(true);
          setOpen(true);
        }}
        className="city-btn inline-flex items-center gap-1.5 rounded-full border border-zinc-700 px-2.5 py-1 text-xs text-zinc-300 hover:border-gecko hover:text-gecko focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gecko"
        aria-label={`See ${sym} traders in 3D`}
      >
        <svg
          viewBox="0 0 16 16"
          className="size-3.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          aria-hidden="true"
        >
          <path d="M2 14V8h3v6M6.5 14V3h3v11M11 14V6h3v8M1 14h14" strokeLinejoin="round" />
        </svg>
        3D
      </button>
      {mounted
        ? createPortal(
            // biome-ignore lint/a11y/useKeyWithClickEvents: a click on the backdrop closes it; Escape already does natively.
            <dialog
              ref={dialog}
              className="city-sheet text-left"
              onClose={() => setOpen(false)}
              onClick={(e) => {
                if (e.target === e.currentTarget) close();
              }}
              aria-label={`${sym} traders in 3D`}
            >
              <div className="flex h-full flex-col gap-5 overflow-y-auto p-4 sm:p-6">
                <header className="flex items-start justify-between gap-4">
                  <div>
                    <h2 className="text-xl font-semibold tracking-tight">{sym} traders in 3D</h2>
                    <p className="mt-1 text-sm text-zinc-400">
                      One tower per top trader. This trade by{" "}
                      <span className="font-mono text-zinc-200">{short(wallet)}</span> is marked.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={close}
                    aria-label="Close"
                    className="rounded-full p-2 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 focus-visible:outline-2 focus-visible:outline-gecko"
                  >
                    <svg
                      viewBox="0 0 16 16"
                      className="size-4"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      aria-hidden="true"
                    >
                      <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" strokeLinecap="round" />
                    </svg>
                  </button>
                </header>
                <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
                  {facts.map((f) => (
                    <div key={f.label}>
                      <dt className="text-xs text-zinc-500">{f.label}</dt>
                      <dd
                        className={`text-lg font-semibold tabular-nums ${f.tone === "good" ? "text-gecko" : f.tone === "bad" ? "text-rose-300" : "text-zinc-100"}`}
                      >
                        {f.value}
                      </dd>
                    </div>
                  ))}
                </dl>
                {city === undefined ? (
                  <CityPlaceholder height={420} />
                ) : city ? (
                  <TraderCity city={city} focusId={wallet} height={440} arrange="side" />
                ) : (
                  <p className="text-sm text-zinc-400">
                    The traders for {sym} couldn't load. Try again in a minute.
                  </p>
                )}
                <section className="space-y-2">
                  <h3 className="text-sm font-semibold text-zinc-200">
                    When each trader was in {sym}
                  </h3>
                  <PriceChart
                    address={token}
                    symbol={symbol}
                    trades="fetch"
                    focusId={wallet}
                    height={240}
                  />
                </section>
                <p className="text-xs text-zinc-500">
                  Tower heights use a square-root scale so small and huge trades fit on one map.
                  Numbers from CoinGecko's top traders and wallet PnL data.
                </p>
              </div>
            </dialog>,
            document.body,
          )
        : null}
    </>
  );
}
