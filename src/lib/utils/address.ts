import { BASE58_ADDRESS } from "@/lib/solana/constants";

export const EVM_ADDRESS = /^0x[a-fA-F0-9]{40}$/;

export type AddressChain = "solana" | "evm";

/** Which family a pasted wallet address belongs to, or null when it is neither. */
export function chainOf(address: string | undefined | null): AddressChain | null {
  const a = address?.trim();
  if (!a) return null;
  if (EVM_ADDRESS.test(a)) return "evm";
  if (BASE58_ADDRESS.test(a)) return "solana";
  return null;
}

/** Deterministic two-color gradient for a wallet, so the same address always looks the same. */
export function walletHues(address: string): [number, number] {
  let h = 2166136261;
  for (let i = 0; i < address.length; i++) {
    h ^= address.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const a = Math.abs(h) % 360;
  return [a, (a + 70 + (Math.abs(h >> 9) % 100)) % 360];
}

const NETWORK_NAMES: Record<string, string> = {
  solana: "Solana",
  eth: "Ethereum",
  base: "Base",
  arbitrum: "Arbitrum",
  bsc: "BNB Chain",
  polygon_pos: "Polygon",
  optimism: "Optimism",
  avax: "Avalanche",
};

/** Readable name for a CoinGecko onchain network id. */
export function networkName(id: string): string {
  return NETWORK_NAMES[id] ?? id;
}
