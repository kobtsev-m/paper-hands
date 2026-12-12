"use client";

import { useCallback, useEffect, useState } from "react";

/** The watchlist lives in this browser only. No account, nothing sent anywhere but the checks. */
const KEY = "paper-hands:watchlist";
const EVENT = "paper-hands:watchlist";

export interface Watched {
  address: string;
  symbol: string | null;
}

function read(): Watched[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((w) => typeof w?.address === "string") : [];
  } catch {
    return [];
  }
}

function write(list: Watched[]) {
  localStorage.setItem(KEY, JSON.stringify(list));
  window.dispatchEvent(new Event(EVENT));
}

export function useWatchlist() {
  const [list, setList] = useState<Watched[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const sync = () => setList(read());
    sync();
    setReady(true);
    window.addEventListener(EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const add = useCallback((w: Watched) => {
    const cur = read();
    if (!cur.some((x) => x.address === w.address)) write([...cur, w].slice(-8));
  }, []);
  const remove = useCallback((address: string) => {
    write(read().filter((x) => x.address !== address));
  }, []);
  const has = useCallback((address: string) => list.some((x) => x.address === address), [list]);

  return { list, ready, add, remove, has };
}
