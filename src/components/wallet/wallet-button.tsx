"use client";

import { ghostCls } from "@/components/ui/primitives";
import { short } from "@/lib/utils/format";
import { type Chain, useWallets } from "@/lib/wallet/provider";

/**
 * Inline "use my wallet" button for pages that take an address. Connecting happens in the top
 * bar; this only offers the connected address, when it fits the page's chain.
 */
export function WalletButton({
  onAddress,
  chains = ["solana", "evm"],
}: {
  onAddress: (address: string) => void;
  chains?: Chain[];
}) {
  const { wallet } = useWallets();
  if (!wallet || !chains.includes(wallet.chain)) return null;
  return (
    <button type="button" className={ghostCls} onClick={() => onAddress(wallet.address)}>
      Use my wallet {short(wallet.address)}
    </button>
  );
}
