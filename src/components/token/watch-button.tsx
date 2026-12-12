"use client";

import Link from "next/link";
import { ghostCls } from "@/components/ui/primitives";
import { useWatchlist } from "@/lib/wallet/watchlist";

export function WatchButton({ address, symbol }: { address: string; symbol: string | null }) {
  const { ready, has, add, remove } = useWatchlist();
  if (!ready) return null;
  return has(address) ? (
    <span className="flex items-center gap-2">
      <Link href="/alerts" className={ghostCls}>
        On your watchlist
      </Link>
      <button type="button" className={ghostCls} onClick={() => remove(address)}>
        Stop watching
      </button>
    </span>
  ) : (
    <button type="button" className={ghostCls} onClick={() => add({ address, symbol })}>
      Watch for rug signs
    </button>
  );
}
