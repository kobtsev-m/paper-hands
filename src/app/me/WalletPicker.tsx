"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { buttonCls, inputCls } from "@/components/ui";
import { WalletButton } from "@/components/WalletButton";

export function WalletPicker({ initial }: { initial?: string }) {
  const router = useRouter();
  const [value, setValue] = useState(initial ?? "");
  const go = (w: string) => router.push(`/me?wallet=${encodeURIComponent(w.trim())}`);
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
      <WalletButton onAddress={go} />
    </div>
  );
}
