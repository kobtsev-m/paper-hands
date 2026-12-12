"use client";

import Link from "next/link";
import type React from "react";
import { useEffect, useRef, useState } from "react";
import { short } from "@/lib/utils/format";
import { type Chain, explorerUrl, useWallets } from "@/lib/wallet/provider";
import { WalletAvatar } from "./wallet-avatar";

const CHAIN_LABEL: Record<Chain, string> = { solana: "Solana", evm: "EVM" };

function ChainBadge({ chain }: { chain: Chain }) {
  return (
    <span
      className={`rounded-full px-1.5 py-px text-[10px] font-medium uppercase tracking-wide ${chain === "solana" ? "bg-violet-400/15 text-violet-200" : "bg-sky-400/15 text-sky-200"}`}
    >
      {CHAIN_LABEL[chain]}
    </span>
  );
}

/** Wallet button in the top bar: connect, then a chip with the address and a menu. */
export function WalletMenu() {
  const { wallet, options, connecting, error, connect, disconnect } = useWallets();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const sol = options.filter((o) => o.chain === "solana");
  const evm = options.filter((o) => o.chain === "evm");

  return (
    <div ref={box} className="relative ml-auto shrink-0 sm:ml-0">
      {wallet ? (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          className="flex items-center gap-2 rounded-full border border-zinc-700 bg-zinc-900/80 py-1 pr-3 pl-1 text-xs transition-colors hover:border-zinc-500 active:scale-[0.98]"
        >
          <WalletAvatar address={wallet.address} size={22} />
          <span className="font-mono text-zinc-100">{short(wallet.address)}</span>
          <ChainBadge chain={wallet.chain} />
        </button>
      ) : (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          className="rounded-full bg-gecko px-3.5 py-1.5 text-xs font-semibold text-zinc-950 transition hover:brightness-110 active:scale-[0.98]"
        >
          Connect wallet
        </button>
      )}

      <div
        data-open={open}
        className="hc-panel top-full right-0 mt-2 w-[min(18rem,calc(100vw-2rem))] rounded-2xl border border-zinc-700/80 bg-zinc-900/95 p-2 text-sm shadow-2xl shadow-black/60 backdrop-blur"
        style={{ "--hc-origin": "top right" } as React.CSSProperties}
      >
        {wallet ? (
          <div className="space-y-1">
            <div className="flex items-center gap-3 rounded-xl bg-zinc-950/60 p-3">
              <WalletAvatar address={wallet.address} size={36} />
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-xs text-zinc-400">
                  {wallet.icon ? (
                    // biome-ignore lint/performance/noImgElement: wallet icons are data URLs
                    <img src={wallet.icon} alt="" className="size-3.5 rounded" />
                  ) : null}
                  {wallet.name} <ChainBadge chain={wallet.chain} />
                </p>
                <p className="truncate font-mono text-xs text-zinc-100" title={wallet.address}>
                  {wallet.address}
                </p>
              </div>
            </div>
            <MenuLink href={`/me?wallet=${wallet.address}`} onClick={() => setOpen(false)}>
              My wallet stats
            </MenuLink>
            <MenuLink href={`/s/wallet/${wallet.address}`} onClick={() => setOpen(false)}>
              My share card
            </MenuLink>
            <button
              type="button"
              className="w-full rounded-lg px-3 py-2 text-left text-zinc-300 hover:bg-zinc-800"
              onClick={async () => {
                await navigator.clipboard.writeText(wallet.address).catch(() => {});
                setCopied(true);
                setTimeout(() => setCopied(false), 1400);
              }}
            >
              {copied ? "Copied" : "Copy address"}
            </button>
            <a
              className="block rounded-lg px-3 py-2 text-zinc-300 hover:bg-zinc-800"
              href={explorerUrl(wallet)}
              target="_blank"
              rel="noreferrer"
            >
              {wallet.chain === "solana" ? "View on Solscan" : "View on DeBank"}
            </a>
            <button
              type="button"
              className="w-full rounded-lg px-3 py-2 text-left text-rose-300 hover:bg-zinc-800"
              onClick={() => {
                void disconnect();
                setOpen(false);
              }}
            >
              Disconnect
            </button>
          </div>
        ) : (
          <div className="space-y-2 p-1">
            <Group title="Solana" note="Halls, stats and token checks">
              {sol.length ? (
                sol.map((o) => (
                  <Option
                    key={o.id}
                    name={o.name}
                    icon={o.icon}
                    busy={connecting === o.id}
                    onClick={async () => {
                      if (await connect(o.id)) setOpen(false);
                    }}
                  />
                ))
              ) : (
                <Get href="https://phantom.com" label="Get Phantom" />
              )}
            </Group>
            <Group title="EVM" note="Wallet stats on Ethereum, Base, Arbitrum and more">
              {evm.length ? (
                evm.map((o) => (
                  <Option
                    key={o.id}
                    name={o.name}
                    icon={o.icon}
                    busy={connecting === o.id}
                    onClick={async () => {
                      if (await connect(o.id)) setOpen(false);
                    }}
                  />
                ))
              ) : (
                <Get href="https://metamask.io" label="Get MetaMask" />
              )}
            </Group>
            {error ? <p className="px-2 text-xs text-rose-300">{error}</p> : null}
            <p className="px-2 pb-1 text-xs text-zinc-500">
              Connecting only reads your address. Nothing is signed. No wallet?{" "}
              <Link
                href="/me"
                className="text-gecko hover:underline"
                onClick={() => setOpen(false)}
              >
                Paste any address
              </Link>
              .
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

function MenuLink({
  href,
  children,
  onClick,
}: {
  href: string;
  children: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <Link
      href={href}
      onClick={onClick}
      className="block rounded-lg px-3 py-2 text-zinc-300 hover:bg-zinc-800"
    >
      {children}
    </Link>
  );
}

function Group({
  title,
  note,
  children,
}: {
  title: string;
  note: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <p className="px-2 pt-1 text-xs font-medium text-zinc-200">{title}</p>
      <p className="px-2 pb-1 text-[11px] text-zinc-500">{note}</p>
      <div className="space-y-0.5">{children}</div>
    </div>
  );
}

function Option({
  name,
  icon,
  busy,
  onClick,
}: {
  name: string;
  icon?: string;
  busy: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={busy}
      aria-busy={busy}
      onClick={onClick}
      className="flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left text-zinc-200 hover:bg-zinc-800"
    >
      {icon ? (
        // biome-ignore lint/performance/noImgElement: wallet icons are data URLs
        <img src={icon} alt="" className="size-5 rounded" />
      ) : (
        <span className="size-5 rounded bg-zinc-700" />
      )}
      <span className="flex-1">{name}</span>
      {busy ? <span className="text-xs text-zinc-500">Check your wallet</span> : null}
    </button>
  );
}

function Get({ href, label }: { href: string; label: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="block rounded-lg px-2 py-2 text-zinc-400 hover:bg-zinc-800"
    >
      No wallet found. {label}
    </a>
  );
}
