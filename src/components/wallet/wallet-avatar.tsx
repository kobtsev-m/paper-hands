import { walletHues } from "@/lib/utils/address";

/** A small gradient disc that is unique per address. */
export function WalletAvatar({ address, size = 20 }: { address: string; size?: number }) {
  const [a, b] = walletHues(address);
  return (
    <span
      aria-hidden
      className="inline-block shrink-0 rounded-full ring-1 ring-white/10"
      style={{
        width: size,
        height: size,
        background: `radial-gradient(circle at 30% 30%, hsl(${a} 85% 70%), hsl(${b} 70% 40%))`,
      }}
    />
  );
}
