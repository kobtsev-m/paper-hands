"use client";

import { ghostCls } from "@/components/ui";
import { useWallet } from "@/lib/solana/wallet";

export function WalletButton({ onAddress }: { onAddress?: (address: string) => void }) {
  const { address, available, connect, disconnect } = useWallet();

  if (!available) {
    return (
      <a className={ghostCls} href="https://phantom.com" target="_blank" rel="noreferrer">
        Get a Solana wallet
      </a>
    );
  }
  if (!address) {
    return (
      <button
        type="button"
        className={ghostCls}
        onClick={async () => {
          await connect();
        }}
      >
        Connect wallet
      </button>
    );
  }
  return (
    <span className="flex items-center gap-2">
      {onAddress && (
        <button type="button" className={ghostCls} onClick={() => onAddress(address)}>
          Use {address.slice(0, 4)}…{address.slice(-4)}
        </button>
      )}
      <button type="button" className={ghostCls} onClick={disconnect}>
        Disconnect
      </button>
    </span>
  );
}
