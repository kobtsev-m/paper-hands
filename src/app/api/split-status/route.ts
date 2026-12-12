import { NextResponse } from "next/server";
import { BASE58_ADDRESS } from "@/lib/solana/constants";
import { findReferenceSignature } from "@/lib/solana/rpc";

/** Checks which Solana Pay references have a confirmed payment onchain. */
export async function GET(req: Request) {
  const refs = (new URL(req.url).searchParams.get("refs") ?? "")
    .split(",")
    .filter((r) => BASE58_ADDRESS.test(r))
    .slice(0, 20);
  const results = await Promise.all(
    refs.map(async (ref) => {
      try {
        return { ref, signature: await findReferenceSignature(ref), error: null };
      } catch (e) {
        return { ref, signature: null, error: (e as Error).message };
      }
    }),
  );
  return NextResponse.json({ results });
}
