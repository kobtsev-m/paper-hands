"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ChipIcon, chipCls } from "@/components/ExampleChip";
import { buttonCls, inputCls } from "@/components/ui";
import { WalletButton } from "@/components/WalletButton";
import type { ExampleWallet } from "@/lib/data/examples";
import { short } from "@/lib/format";

export function WalletPicker({
  initial,
  examples,
}: {
  initial?: string;
  examples: ExampleWallet[];
}) {
  const router = useRouter();
  const [value, setValue] = useState(initial ?? "");
  const go = (w: string) => {
    setValue(w.trim());
    router.push(`/me?wallet=${encodeURIComponent(w.trim())}`);
  };
  return (
    <div className="space-y-3">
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
        <button type="submit" className={`${buttonCls} shrink-0 whitespace-nowrap`}>
          Show stats
        </button>
      </form>
      {examples.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-zinc-500">Try:</span>
          {examples.map((x) => (
            <button
              key={x.wallet}
              type="button"
              className={chipCls(initial === x.wallet)}
              onClick={() => go(x.wallet)}
            >
              <ChipIcon src={x.image} text={x.label} />
              {x.label}
              <span className="font-mono text-zinc-500">{short(x.wallet)}</span>
            </button>
          ))}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-zinc-500">Or use your own:</span>
        <WalletButton onAddress={go} />
      </div>
    </div>
  );
}
