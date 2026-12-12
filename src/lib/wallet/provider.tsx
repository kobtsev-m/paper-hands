"use client";

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

/**
 * Wallet connect without a wallet SDK. Solana wallets are found on their injected globals
 * (Phantom, Backpack, Solflare). EVM wallets announce themselves through EIP-6963, with
 * window.ethereum as the fallback. Connecting only reads the address: nothing is ever signed.
 */

export type Chain = "solana" | "evm";

export interface WalletOption {
  id: string;
  name: string;
  chain: Chain;
  icon?: string;
}

export interface Connected extends WalletOption {
  address: string;
}

interface SolanaProvider {
  publicKey?: { toString(): string } | null;
  connect(opts?: { onlyIfTrusted?: boolean }): Promise<unknown>;
  disconnect(): Promise<void>;
}

interface Eip1193 {
  request(args: { method: string; params?: unknown[] }): Promise<unknown>;
  on?(event: string, fn: (...args: unknown[]) => void): void;
  removeListener?(event: string, fn: (...args: unknown[]) => void): void;
}

declare global {
  interface Window {
    phantom?: { solana?: SolanaProvider };
    solana?: SolanaProvider & { isPhantom?: boolean };
    backpack?: SolanaProvider;
    solflare?: SolanaProvider & { isSolflare?: boolean };
    ethereum?: Eip1193 & { isMetaMask?: boolean; isRabby?: boolean; isCoinbaseWallet?: boolean };
  }
}

const KEY = "ph.wallet";

/** Fallback icons for Solana wallets that inject a provider but no icon. */
const SOL_ICONS: Record<string, string> = {
  Phantom: "/wallets/phantom.svg",
  Backpack: "/wallets/backpack.svg",
  Solflare: "/wallets/solflare.svg",
};

/**
 * Icons that Solana wallets publish through the Wallet Standard. Wallets register either when the
 * app announces itself or by announcing themselves later, so both events are handled.
 */
const standardIcons = new Map<string, string>();
type StdWallet = { name?: string; icon?: string };
function listenForStandardWallets(onChange: () => void): () => void {
  const api = {
    register: (...wallets: StdWallet[]) => {
      for (const w of wallets) if (w?.name && w.icon) standardIcons.set(w.name, w.icon);
      onChange();
      return () => {};
    },
  };
  const onRegister = (e: Event) => {
    const cb = (e as CustomEvent<(a: typeof api) => void>).detail;
    if (typeof cb === "function") cb(api);
  };
  window.addEventListener("wallet-standard:register-wallet", onRegister);
  try {
    window.dispatchEvent(new CustomEvent("wallet-standard:app-ready", { detail: api }));
  } catch {
    // Older browsers: the fallback icons are used.
  }
  return () => window.removeEventListener("wallet-standard:register-wallet", onRegister);
}

function solIcon(name: string): string | undefined {
  return standardIcons.get(name) ?? SOL_ICONS[name];
}

function solanaProviders(): Array<{ option: WalletOption; provider: SolanaProvider }> {
  if (typeof window === "undefined") return [];
  const out: Array<{ option: WalletOption; provider: SolanaProvider }> = [];
  const phantom = window.phantom?.solana ?? (window.solana?.isPhantom ? window.solana : undefined);
  if (phantom)
    out.push({
      option: { id: "sol:phantom", name: "Phantom", chain: "solana", icon: solIcon("Phantom") },
      provider: phantom,
    });
  if (window.backpack)
    out.push({
      option: { id: "sol:backpack", name: "Backpack", chain: "solana", icon: solIcon("Backpack") },
      provider: window.backpack,
    });
  if (window.solflare)
    out.push({
      option: { id: "sol:solflare", name: "Solflare", chain: "solana", icon: solIcon("Solflare") },
      provider: window.solflare,
    });
  if (!out.length && window.solana)
    out.push({
      option: { id: "sol:injected", name: "Solana wallet", chain: "solana" },
      provider: window.solana,
    });
  return out;
}

function solAddress(r: unknown, p: SolanaProvider): string | null {
  const pk = (r as { publicKey?: { toString(): string } } | undefined)?.publicKey ?? p.publicKey;
  return pk ? pk.toString() : null;
}

interface Ctx {
  wallet: Connected | null;
  options: WalletOption[];
  connecting: string | null;
  error: string | null;
  connect(id: string): Promise<Connected | null>;
  disconnect(): Promise<void>;
}

const WalletCtx = createContext<Ctx | null>(null);

export function WalletProvider({ children }: { children: ReactNode }) {
  const [wallet, setWallet] = useState<Connected | null>(null);
  const [evm, setEvm] = useState<Map<string, { option: WalletOption; provider: Eip1193 }>>(
    new Map(),
  );
  const [sol, setSol] = useState<Array<{ option: WalletOption; provider: SolanaProvider }>>([]);
  const [connecting, setConnecting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Discover wallets. Solana extensions inject before load; EIP-6963 wallets answer a request event.
  useEffect(() => {
    setSol(solanaProviders());
    const stopStandard = listenForStandardWallets(() => setSol(solanaProviders()));
    const found = new Map<string, { option: WalletOption; provider: Eip1193 }>();
    const onAnnounce = (e: Event) => {
      const d = (
        e as CustomEvent<{ info: { rdns: string; name: string; icon: string }; provider: Eip1193 }>
      ).detail;
      if (!d?.info?.rdns) return;
      found.set(`evm:${d.info.rdns}`, {
        option: { id: `evm:${d.info.rdns}`, name: d.info.name, chain: "evm", icon: d.info.icon },
        provider: d.provider,
      });
      setEvm(new Map(found));
    };
    window.addEventListener("eip6963:announceProvider", onAnnounce);
    window.dispatchEvent(new Event("eip6963:requestProvider"));
    const t = setTimeout(() => {
      if (!found.size && window.ethereum) {
        found.set("evm:injected", {
          option: {
            id: "evm:injected",
            name: window.ethereum.isMetaMask ? "MetaMask" : "Browser wallet",
            chain: "evm",
          },
          provider: window.ethereum,
        });
        setEvm(new Map(found));
      }
      setSol(solanaProviders());
    }, 400);
    return () => {
      window.removeEventListener("eip6963:announceProvider", onAnnounce);
      stopStandard();
      clearTimeout(t);
    };
  }, []);

  const options = useMemo(
    () => [...sol.map((s) => s.option), ...[...evm.values()].map((e) => e.option)],
    [sol, evm],
  );

  const find = useCallback(
    (id: string) => sol.find((s) => s.option.id === id) ?? evm.get(id),
    [sol, evm],
  );

  // Reconnect silently to the wallet used last time, if the site is still trusted.
  useEffect(() => {
    if (wallet) return;
    const saved = typeof localStorage !== "undefined" ? localStorage.getItem(KEY) : null;
    if (!saved) return;
    const hit = find(saved);
    if (!hit) return;
    let live = true;
    (async () => {
      try {
        if (hit.option.chain === "solana") {
          const p = hit.provider as SolanaProvider;
          const r = await p.connect({ onlyIfTrusted: true });
          const a = solAddress(r, p);
          if (a && live) setWallet({ ...hit.option, address: a });
        } else {
          const accts = (await (hit.provider as Eip1193).request({
            method: "eth_accounts",
          })) as string[];
          if (accts?.[0] && live) setWallet({ ...hit.option, address: accts[0] });
        }
      } catch {
        // Not trusted any more: stay disconnected.
      }
    })();
    return () => {
      live = false;
    };
  }, [find, wallet]);

  // Follow account switches in EVM wallets.
  useEffect(() => {
    if (wallet?.chain !== "evm") return;
    const hit = evm.get(wallet.id);
    if (!hit?.provider.on) return;
    const onChange = (...args: unknown[]) => {
      const accts = args[0] as string[];
      setWallet((w) => (w && accts?.[0] ? { ...w, address: accts[0] } : null));
    };
    hit.provider.on("accountsChanged", onChange);
    return () => hit.provider.removeListener?.("accountsChanged", onChange);
  }, [wallet, evm]);

  const connect = useCallback(
    async (id: string) => {
      const hit = find(id);
      if (!hit) return null;
      setConnecting(id);
      setError(null);
      try {
        let address: string | null = null;
        if (hit.option.chain === "solana") {
          const p = hit.provider as SolanaProvider;
          address = solAddress(await p.connect(), p);
        } else {
          const accts = (await (hit.provider as Eip1193).request({
            method: "eth_requestAccounts",
          })) as string[];
          address = accts?.[0] ?? null;
        }
        if (!address) throw new Error("The wallet didn't share an address.");
        const w = { ...hit.option, address };
        setWallet(w);
        localStorage.setItem(KEY, id);
        return w;
      } catch (e) {
        setError((e as Error).message || "Connection was cancelled.");
        return null;
      } finally {
        setConnecting(null);
      }
    },
    [find],
  );

  const disconnect = useCallback(async () => {
    const hit = wallet ? find(wallet.id) : undefined;
    if (hit && hit.option.chain === "solana")
      await (hit.provider as SolanaProvider).disconnect().catch(() => {});
    localStorage.removeItem(KEY);
    setWallet(null);
  }, [wallet, find]);

  const value = useMemo(
    () => ({ wallet, options, connecting, error, connect, disconnect }),
    [wallet, options, connecting, error, connect, disconnect],
  );
  return <WalletCtx.Provider value={value}>{children}</WalletCtx.Provider>;
}

export function useWallets(): Ctx {
  const c = useContext(WalletCtx);
  if (!c) throw new Error("useWallets needs WalletProvider");
  return c;
}

export function explorerUrl(w: { address: string; chain: Chain }): string {
  return w.chain === "solana"
    ? `https://solscan.io/account/${w.address}`
    : `https://debank.com/profile/${w.address}`;
}
