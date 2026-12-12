import { Suspense } from "react";
import { BoardSkeleton, SignalBoard } from "@/components/boards/boards";
import { PageHeader } from "@/components/ui/primitives";
import { exampleTokens } from "@/lib/data/examples";
import { MINTS } from "@/lib/solana/constants";
import { Alerts } from "./alerts";

export const dynamic = "force-dynamic";

export default async function Page() {
  const examples = (await exampleTokens().catch(() => [])).filter((t) => t.address !== MINTS.USDC);
  return (
    <>
      <PageHeader
        kicker="While you hold"
        title="Rug alert"
        sub="Watch the tokens you hold. We check the price, the money in the pools, big wallets selling, holder concentration and who can mint more."
      />
      <Alerts examples={examples} />
      <Suspense fallback={<BoardSkeleton rows={4} grid={false} />}>
        <SignalBoard />
      </Suspense>
    </>
  );
}
