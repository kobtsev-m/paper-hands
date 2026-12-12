import type { ReactNode } from "react";

/** A small pill with a round icon, used for the "Try" examples. */
export function chipCls(active = false) {
  return `inline-flex items-center gap-2 rounded-full border py-1 pr-3 pl-1 text-xs text-zinc-200 transition hover:border-zinc-500 hover:bg-zinc-900 ${
    active ? "border-gecko" : "border-zinc-700"
  }`;
}

export function ChipIcon({ src, text }: { src: string | null; text: string }): ReactNode {
  if (!src || src === "missing.png")
    return (
      <span className="grid size-5 shrink-0 place-items-center rounded-full bg-gecko/20 text-[9px] font-semibold text-gecko">
        {text.slice(0, 2)}
      </span>
    );
  return (
    // biome-ignore lint/performance/noImgElement: small remote token icons from CoinGecko
    <img
      src={src}
      alt=""
      className="size-5 shrink-0 rounded-full ring-1 ring-white/10"
      loading="lazy"
    />
  );
}
