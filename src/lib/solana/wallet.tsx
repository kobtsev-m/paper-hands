"use client";

import { useCallback, useEffect, useState } from "react";

/**
 * Stub wallet connect: talks to an injected Phantom/Backpack/Solflare-style provider directly.
 * Full build: swap for @solana/wallet-adapter-react or Wallet Standard to support every wallet
 * plus mobile deep links.
 */
interface InjectedProvider {
  isPhantom?: boolean;
  publicKey?: { toString(): string } | null;
  connect(opts?: { onlyIfTrusted?: boolean }): Promise<{ publicKey: { toString(): string } }>;
  disconnect(): Promise<void>;
}

declare global {
  interface Window {
    phantom?: { solana?: InjectedProvider };
    solana?: InjectedProvider;
  }
}

function provider(): InjectedProvider | undefined {
  if (typeof window === "undefined") return undefined;
  return window.phantom?.solana ?? window.solana;
}

export function useWallet() {
  const [address, setAddress] = useState<string | null>(null);
  const [available, setAvailable] = useState(false);

  useEffect(() => {
    const p = provider();
    setAvailable(Boolean(p));
    p?.connect({ onlyIfTrusted: true })
      .then((r) => setAddress(r.publicKey.toString()))
      .catch(() => {});
  }, []);

  const connect = useCallback(async () => {
    const p = provider();
    if (!p) return;
    const r = await p.connect();
    setAddress(r.publicKey.toString());
  }, []);

  const disconnect = useCallback(async () => {
    await provider()?.disconnect();
    setAddress(null);
  }, []);

  return { address, available, connect, disconnect };
}
