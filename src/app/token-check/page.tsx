import { PageHeader } from "@/components/ui";
import { BASE58_ADDRESS } from "@/lib/solana/constants";
import { TokenCheck } from "./TokenCheck";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ address?: string }>;
}) {
  const { address } = await searchParams;
  return (
    <>
      <PageHeader
        kicker="Before you buy"
        title="Check a token first"
        sub="Paste a Solana token address, or pick one from your wallet. You get a plain-English check before you swap."
      />
      <TokenCheck initial={address && BASE58_ADDRESS.test(address) ? address : undefined} />
    </>
  );
}
