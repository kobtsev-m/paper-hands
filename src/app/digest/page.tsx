import { PageHeader } from "@/components/ui";
import { Digest } from "./Digest";

export default function Page() {
  return (
    <>
      <PageHeader
        kicker="Variant B"
        title="Wallet Weekly"
        sub="Connect a Solana wallet, or paste any address. You get your wallet's week in a few plain sentences."
      />
      <Digest />
    </>
  );
}
