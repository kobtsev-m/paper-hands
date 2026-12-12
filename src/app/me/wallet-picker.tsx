"use client";

import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { useState, useTransition } from "react";
import { PickProvider } from "@/components/boards/pick";
import { ChipIcon, chipCls } from "@/components/ui/example-chip";
import { buttonCls, inputCls, ResultsSkeleton, Spinner } from "@/components/ui/primitives";
import { WalletButton } from "@/components/wallet/wallet-button";
import type { ExampleWallet } from "@/lib/data/examples";
import { short } from "@/lib/utils/format";

export function WalletPicker({
  initial,
  examples,
  children,
}: {
  initial?: string;
  examples: ExampleWallet[];
  /** Shown under the chips (hidden while a wallet loads), e.g. a board of wallets to try. */
  children?: ReactNode;
}) {
  const router = useRouter();
  const [value, setValue] = useState(initial ?? "");
  const [pending, start] = useTransition();
  const [loading, setLoading] = useState("");
  const go = (w: string) => {
    const v = w.trim();
    setValue(v);
    setLoading(v);
    start(() => router.push(`/me?wallet=${encodeURIComponent(v)}`));
  };
  return (
    // While a wallet loads, data-pending hides the old results (see .me-results in globals.css).
    <div className="space-y-3" data-pending={pending || undefined}>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (value.trim()) go(value);
        }}
      >
        <input
          className={inputCls}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Paste a Solana or EVM wallet address"
        />
        <button
          type="submit"
          disabled={pending}
          aria-busy={pending}
          className={`${buttonCls} inline-flex shrink-0 items-center gap-2 whitespace-nowrap`}
        >
          {pending ? <Spinner /> : null}
          {pending ? "Loading" : "Show stats"}
        </button>
      </form>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <WalletButton onAddress={go} />
        {examples.map((x) => (
          <button
            key={x.wallet}
            type="button"
            className={chipCls(pending ? loading === x.wallet : initial === x.wallet)}
            disabled={pending}
            onClick={() => go(x.wallet)}
          >
            {pending && loading === x.wallet ? (
              <Spinner className="h-4 w-4 text-gecko" />
            ) : (
              <ChipIcon src={x.image} text={x.label} />
            )}
            {x.label}
            <span className="font-mono text-zinc-500">{short(x.wallet)}</span>
          </button>
        ))}
      </div>
      {pending ? (
        <div className="pt-5">
          <ResultsSkeleton label={`Reading ${short(loading)} from CoinGecko`} />
        </div>
      ) : null}
      {children ? (
        <PickProvider onPick={go}>
          <div className="me-results pt-3">{children}</div>
        </PickProvider>
      ) : null}
    </div>
  );
}
