import bs58 from "bs58";

/** Solana Pay transfer request URL (spec: docs.solanapay.com/spec). */
export function transferRequestUrl(o: {
  recipient: string;
  amount: string;
  splToken?: string;
  reference: string;
  label: string;
  message: string;
}): string {
  const q = new URLSearchParams();
  q.set("amount", o.amount);
  if (o.splToken) q.set("spl-token", o.splToken);
  q.set("reference", o.reference);
  q.set("label", o.label);
  q.set("message", o.message);
  return `solana:${o.recipient}?${q.toString()}`;
}

/** Random 32-byte reference key, base58. Used to find the payment onchain later. */
export function newReference(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return bs58.encode(bytes);
}
