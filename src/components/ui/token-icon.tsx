export function TokenIcon({ src, symbol }: { src: string | null; symbol: string | null }) {
  if (!src || src === "missing.png") {
    return (
      <span className="grid size-6 shrink-0 place-items-center rounded-full bg-zinc-800 text-[10px] text-zinc-400">
        {(symbol ?? "?").slice(0, 2)}
      </span>
    );
  }
  // biome-ignore lint/performance/noImgElement: small remote token icons from CoinGecko
  return <img src={src} alt="" className="size-6 shrink-0 rounded-full" loading="lazy" />;
}
