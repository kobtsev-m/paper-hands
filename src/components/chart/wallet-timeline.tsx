"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  estimateTrade,
  type History,
  monthLabel,
  monthTicks,
  span,
  type Trade,
  type TradeInput,
} from "@/lib/analysis/chart-history";
import { usd } from "@/lib/utils/format";
import { loadHistory, TradeTip, useWidth } from "./price-chart";

const DAY = 86_400_000;
const ROW = 46;
const LABEL = 72;
const RESULT = 150;

interface Row {
  trade: Trade;
  history: History | null;
}

/**
 * One row per token this wallet traded: the token's price as a faint line, and a bar from the
 * estimated buy to the estimated sell. Hovering a row dims the rest and shows the numbers.
 */
export function WalletTimeline({ trades }: { trades: TradeInput[] }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const [wrap, width] = useWidth<HTMLDivElement>();

  useEffect(() => {
    let live = true;
    Promise.all(trades.map((t) => loadHistory(t.id, 1000))).then((hs) => {
      if (!live) return;
      setRows(
        trades.map((t, i) => ({
          trade: estimateTrade(hs[i]?.points ?? [], t),
          history: hs[i],
        })),
      );
    });
    return () => {
      live = false;
    };
  }, [trades]);

  const dated = useMemo(() => (rows ?? []).filter((r) => r.trade.dated), [rows]);
  const range = useMemo(() => {
    if (!dated.length) return null;
    const a = Math.min(...dated.map((r) => r.trade.buyAt));
    const b = Math.max(...dated.map((r) => r.trade.sellAt));
    const pad = Math.max(14 * DAY, (b - a) * 0.12);
    return { t0: a - pad, t1: Math.min(Date.now(), b + pad) };
  }, [dated]);

  const wide = width >= 560;
  const trackW = Math.max(60, width - LABEL - (wide ? RESULT : 0) - 24);

  if (rows === null) {
    return (
      <div
        ref={wrap}
        className="animate-pulse rounded-2xl border border-zinc-800 bg-zinc-900/60"
        style={{ height: Math.min(trades.length, 8) * ROW + 40 }}
        role="status"
        aria-label="Loading trade timeline"
      />
    );
  }
  if (!range || !dated.length) {
    return <div ref={wrap} />;
  }

  const x = (t: number) => ((t - range.t0) / (range.t1 - range.t0)) * trackW;
  const multiYear = new Date(range.t0).getUTCFullYear() !== new Date(range.t1).getUTCFullYear();
  const all = dated.map((r) => r.trade);

  return (
    <div className="space-y-2">
      <div ref={wrap} className="relative rounded-2xl border border-zinc-800 bg-zinc-950/60 p-3">
        <ul onPointerLeave={() => setActive(null)}>
          {dated.map(({ trade: t, history }) => {
            const pts = (history?.points ?? []).filter((p) => p[0] >= range.t0 && p[0] <= range.t1);
            let lo = Number.POSITIVE_INFINITY;
            let hi = 0;
            for (const p of pts) {
              lo = Math.min(lo, p[1]);
              hi = Math.max(hi, p[1]);
            }
            const ly = (v: number) =>
              hi > lo
                ? 6 +
                  (1 - (Math.log(v) - Math.log(lo)) / (Math.log(hi) - Math.log(lo))) * (ROW - 20)
                : ROW / 2;
            const line = pts
              .map((p, i) => `${i ? "L" : "M"}${x(p[0]).toFixed(1)},${ly(p[1]).toFixed(1)}`)
              .join("");
            const up = t.realized >= 0;
            const on = active === t.id;
            const a = x(t.buyAt);
            const b = Math.max(a + 4, x(t.sellAt));
            return (
              <li
                key={t.id}
                className="relative grid items-center gap-3 motion-safe:transition-opacity motion-safe:duration-150"
                style={{
                  gridTemplateColumns: `${LABEL}px ${trackW}px${wide ? ` ${RESULT}px` : ""}`,
                  height: ROW,
                  opacity: active && !on ? 0.3 : 1,
                }}
                onPointerEnter={() => setActive(t.id)}
              >
                <Link
                  href={`/token/${t.id}`}
                  className="truncate text-sm font-medium text-zinc-200 hover:text-gecko focus-visible:outline-2 focus-visible:outline-gecko"
                  onFocus={() => setActive(t.id)}
                  onBlur={() => setActive(null)}
                >
                  {t.name ?? "Token"}
                </Link>
                <svg
                  width={trackW}
                  height={ROW}
                  className="block overflow-visible"
                  aria-hidden="true"
                >
                  <line x1="0" x2={trackW} y1={ROW - 6} y2={ROW - 6} stroke="#27272a" />
                  <path
                    d={line}
                    fill="none"
                    stroke="#a1a1aa"
                    strokeOpacity="0.45"
                    strokeWidth="1.2"
                  />
                  <rect
                    x={a}
                    y={ROW - 12}
                    width={b - a}
                    height="8"
                    rx="4"
                    fill={up ? "#8dc63f" : "#fb7185"}
                    opacity={t.holding ? 0.55 : 0.95}
                  />
                  <circle
                    cx={a}
                    cy={ly(t.buyPrice ?? lo)}
                    r="3"
                    fill="#09090b"
                    stroke={up ? "#8dc63f" : "#fb7185"}
                    strokeWidth="1.5"
                  />
                  {t.holding ? null : (
                    <circle
                      cx={b}
                      cy={ly(t.sellPrice ?? lo)}
                      r="3"
                      fill={up ? "#8dc63f" : "#fb7185"}
                    />
                  )}
                </svg>
                {wide ? (
                  <p className="text-right text-xs leading-snug">
                    <span className="block text-zinc-400">
                      {t.holding ? "still holding" : span(t.buyAt, t.sellAt)}
                    </span>
                    <span className={up ? "text-gecko" : "text-rose-300"}>
                      {usd(t.realized, { sign: true })}
                    </span>
                    {t.missed > 0 ? (
                      <span className="text-rose-300">, missed {usd(t.missed)}</span>
                    ) : null}
                  </p>
                ) : null}
                {on ? (
                  <div
                    className="pointer-events-none absolute z-10 w-max max-w-64 rounded-lg border border-zinc-700 bg-zinc-900/95 px-3 py-2 text-xs leading-relaxed text-zinc-300 shadow-lg"
                    style={{
                      left: Math.min(LABEL + b + 12, Math.max(0, width - 280)),
                      top: ROW - 4,
                    }}
                  >
                    <TradeTip t={t} all={all} />
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
        <div
          className="relative h-4 text-[10px] text-zinc-500"
          style={{ marginLeft: LABEL + 12, width: trackW }}
        >
          {monthTicks(range.t0, range.t1, Math.max(2, Math.floor(trackW / 80))).map((t) => (
            <span key={t} className="absolute -translate-x-1/2" style={{ left: x(t) }}>
              {monthLabel(t, multiYear || new Date(t).getUTCMonth() === 0)}
            </span>
          ))}
        </div>
      </div>
      <p className="text-xs text-zinc-500">
        Bars run from the estimated buy to the estimated sell. CoinGecko gives average prices, not
        trade dates, so each trade is placed where the price matched them. The grey line is the
        token's price over the same months.
      </p>
    </div>
  );
}
