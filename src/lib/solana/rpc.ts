import "server-only";

/** Minimal Solana JSON-RPC over fetch. No web3.js needed for these reads. */
const RPC_URL = process.env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com";

const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const TOKEN_2022_PROGRAM = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";

async function rpc<T>(method: string, params: unknown[]): Promise<T> {
  const res = await fetch(RPC_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Solana RPC ${res.status} on ${method}`);
  const json = (await res.json()) as { result?: T; error?: { message: string } };
  if (json.error) throw new Error(`Solana RPC ${method}: ${json.error.message}`);
  return json.result as T;
}

export interface MintInfo {
  mintAuthority: string | null;
  freezeAuthority: string | null;
  decimals: number;
  supply: string;
  program: "spl-token" | "spl-token-2022" | string;
}

/** Onchain truth for a mint: who can mint more, who can freeze. */
export async function getMintInfo(mint: string): Promise<MintInfo | null> {
  const result = await rpc<{
    value: {
      data: {
        program: string;
        parsed?: {
          type: string;
          info: {
            mintAuthority: string | null;
            freezeAuthority: string | null;
            decimals: number;
            supply: string;
          };
        };
      };
    } | null;
  }>("getAccountInfo", [mint, { encoding: "jsonParsed" }]);
  const parsed = result.value?.data.parsed;
  if (parsed?.type !== "mint") return null;
  return { ...parsed.info, program: result.value?.data.program ?? "unknown" };
}

export interface Holding {
  mint: string;
  amount: number;
}

/** SOL balance plus every non-zero SPL / Token-2022 balance of a wallet. */
export async function getHoldings(owner: string): Promise<Holding[]> {
  const [lamports, ...tokenAccounts] = await Promise.all([
    rpc<{ value: number }>("getBalance", [owner]),
    ...[TOKEN_PROGRAM, TOKEN_2022_PROGRAM].map((programId) =>
      rpc<{
        value: Array<{
          account: {
            data: { parsed: { info: { mint: string; tokenAmount: { uiAmount: number | null } } } };
          };
        }>;
      }>("getTokenAccountsByOwner", [owner, { programId }, { encoding: "jsonParsed" }]),
    ),
  ]);

  const byMint = new Map<string, number>();
  for (const list of tokenAccounts) {
    for (const { account } of list.value) {
      const { mint, tokenAmount } = account.data.parsed.info;
      const amt = tokenAmount.uiAmount ?? 0;
      if (amt > 0) byMint.set(mint, (byMint.get(mint) ?? 0) + amt);
    }
  }
  const holdings: Holding[] = [...byMint].map(([mint, amount]) => ({ mint, amount }));
  holdings.unshift({
    mint: "So11111111111111111111111111111111111111112",
    amount: lamports.value / 1e9,
  });
  return holdings;
}

/** Solana Pay: a payment is found by looking up signatures that reference the request's key. */
export async function findReferenceSignature(reference: string): Promise<string | null> {
  const sigs = await rpc<Array<{ signature: string; err: unknown }>>("getSignaturesForAddress", [
    reference,
    { limit: 1 },
  ]);
  const ok = sigs.find((s) => !s.err);
  return ok?.signature ?? null;
}
