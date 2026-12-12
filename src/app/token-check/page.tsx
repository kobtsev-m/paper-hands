import { Suspense } from "react";
import { BoardSkeleton, RiskBoard } from "@/components/boards/boards";
import { PageHeader } from "@/components/ui/primitives";
import { exampleTokens } from "@/lib/data/examples";
import { BASE58_ADDRESS } from "@/lib/solana/constants";
import { TokenCheck } from "./token-check";

export const dynamic = "force-dynamic";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ address?: string }>;
}) {
  const { address } = await searchParams;
  const examples = await exampleTokens().catch(() => []);
  return (
    <>
      <PageHeader
        kicker="Before you buy"
        title="Check a token first"
        sub="Paste a Solana token address, or pick one from your wallet. You get a plain-English check before you swap."
      />
      <TokenCheck
        initial={address && BASE58_ADDRESS.test(address) ? address : undefined}
        examples={examples}
        idle={
          <Suspense fallback={<BoardSkeleton />}>
            <RiskBoard />
          </Suspense>
        }
      />
    </>
  );
}
