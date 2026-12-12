"use client";

import { useEffect, useRef, useState } from "react";
import { buttonCls } from "@/components/ui/primitives";

const outline =
  "rounded-xl border border-zinc-700 px-4 py-3 text-sm text-zinc-200 transition hover:border-zinc-500";

import type { ShareCard } from "@/lib/data/share";
import { usd } from "@/lib/utils/format";

/** Counts up to the card's number once, unless the reader prefers less motion. */
function useCountUp(target: number, ms = 1400) {
  const [n, setN] = useState(target);
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t0 = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / ms);
      setN(target * (1 - (1 - p) ** 3));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    setN(0);
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return n;
}

export function ShareView({ card, path, image }: { card: ShareCard; path: string; image: string }) {
  const n = useCountUp(card.amount);
  const [gif, setGif] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const good = card.tone === "good";
  const sign = card.kind === "joy" || card.kind === "wallet";

  useEffect(() => {
    fetch(`/api/gif?q=${encodeURIComponent(card.gif)}`)
      .then((r) => r.json() as Promise<{ url: string | null }>)
      .then((d) => setGif(d.url))
      .catch(() => {});
  }, [card.gif]);

  const url = typeof window === "undefined" ? path : `${window.location.origin}${path}`;
  const tweet = `https://x.com/intent/post?text=${encodeURIComponent(card.post)}&url=${encodeURIComponent(url)}`;

  return (
    <div className="space-y-4">
      <div
        className={`card-rise relative overflow-hidden rounded-3xl border p-6 sm:p-8 ${
          good
            ? "border-emerald-900/60 bg-gradient-to-br from-emerald-950/70 via-zinc-950 to-zinc-950"
            : "border-rose-900/60 bg-gradient-to-br from-rose-950/70 via-zinc-950 to-zinc-950"
        }`}
      >
        <div className="card-shine pointer-events-none absolute inset-0" />
        <div className="relative flex items-start gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-sm text-zinc-300">
              {card.image ? (
                // biome-ignore lint/performance/noImgElement: remote token logos, tiny
                <img src={card.image} alt="" className="h-6 w-6 rounded-full" />
              ) : null}
              <span className="truncate">{card.kicker}</span>
            </div>
            <p
              className={`mt-3 text-5xl font-bold tabular-nums tracking-tight sm:text-6xl ${
                good ? "text-emerald-300" : "text-rose-300"
              }`}
            >
              {usd(n, { sign })}
            </p>
            <p className="mt-3 text-sm text-zinc-400">{card.caption}</p>
            {card.badge ? (
              <p className="mt-4 inline-flex items-baseline gap-2 rounded-full border border-gecko/30 bg-gecko/10 px-3 py-1 text-sm text-zinc-200">
                <span className="font-bold tabular-nums text-gecko">{card.badge.value}</span>
                {card.badge.label}
              </p>
            ) : null}
          </div>
          {gif ? (
            // biome-ignore lint/performance/noImgElement: animated GIF from KLIPY
            <img
              src={gif}
              alt="Reaction GIF"
              className="card-rise hidden h-32 w-32 shrink-0 rounded-2xl object-cover sm:block"
            />
          ) : null}
        </div>
        <dl className="relative mt-6 grid grid-cols-3 gap-2">
          {card.facts.map((f) => (
            <div key={f.label} className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-3">
              <dt className="text-xs text-zinc-500">{f.label}</dt>
              <dd className="mt-1 text-sm font-semibold tabular-nums sm:text-base">{f.value}</dd>
            </div>
          ))}
        </dl>
        {gif ? (
          <p className="relative mt-3 text-right text-[10px] text-zinc-600">GIF via KLIPY</p>
        ) : null}
      </div>

      <div className="flex flex-wrap justify-center gap-2">
        <button
          type="button"
          className={buttonCls}
          onClick={() => {
            navigator.clipboard
              ?.writeText(url)
              .then(() => {
                setCopied(true);
                setTimeout(() => setCopied(false), 1600);
              })
              .catch(() => {});
          }}
        >
          {copied ? "Link copied" : "Copy link"}
        </button>
        <a className={outline} href={tweet} target="_blank" rel="noopener noreferrer">
          Share on X
        </a>
        <a className={outline} href={`${image}?download=1`} download>
          Download image
        </a>
      </div>
    </div>
  );
}
