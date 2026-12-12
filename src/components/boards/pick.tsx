"use client";

import { createContext, type ReactNode, useContext } from "react";
import { useWatchlist } from "@/lib/wallet/watchlist";

/**
 * Lets a board rendered on the server hand a pick (a token or a wallet) to the form above it,
 * so a click runs the same check, with the same loader, as typing the address.
 */
const PickContext = createContext<((value: string) => void) | null>(null);

export function PickProvider({
  onPick,
  children,
}: {
  onPick: (value: string) => void;
  children: ReactNode;
}) {
  return <PickContext.Provider value={onPick}>{children}</PickContext.Provider>;
}

export function PickButton({
  value,
  className,
  children,
}: {
  value: string;
  className?: string;
  children: ReactNode;
}) {
  const pick = useContext(PickContext);
  return (
    <button
      type="button"
      className={className}
      onClick={() => {
        pick?.(value);
        window.scrollTo({ top: 0, behavior: "smooth" });
      }}
    >
      {children}
    </button>
  );
}

/** Adds a token to the rug alert watchlist, or shows that it is already watched. */
export function QuickWatchButton({ address, symbol }: { address: string; symbol: string }) {
  const { has, add, ready } = useWatchlist();
  const on = ready && has(address);
  return (
    <button
      type="button"
      disabled={on}
      onClick={() => {
        add({ address, symbol });
        window.scrollTo({ top: 0, behavior: "smooth" });
      }}
      className={`shrink-0 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
        on
          ? "border-zinc-800 text-zinc-500"
          : "border-zinc-700 text-zinc-200 hover:border-gecko hover:text-gecko"
      }`}
    >
      {on ? "Watching" : "Watch"}
    </button>
  );
}
