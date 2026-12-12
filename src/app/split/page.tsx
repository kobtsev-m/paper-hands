import { PageHeader } from "@/components/ui";
import { Split } from "./Split";

export default function Page() {
  return (
    <>
      <PageHeader
        kicker="Variant C"
        title="Split It"
        sub="Enter the bill in your local currency. Each friend scans a QR and pays their share in SOL or USDC, at today's CoinGecko rate."
      />
      <Split />
    </>
  );
}
