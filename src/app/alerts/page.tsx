import { Attribution, PageHeader } from "@/components/ui";
import { Alerts } from "./Alerts";

export default function Page() {
  return (
    <>
      <PageHeader
        kicker="While you hold"
        title="Rug alert"
        sub="Watch the tokens you hold. We check the price, the money in the pools, big wallets selling, holder concentration and who can mint more."
      />
      <Alerts />
      <Attribution />
    </>
  );
}
