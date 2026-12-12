"use client";

import { type PointerEvent, useEffect, useMemo, useRef, useState } from "react";
import {
  type ChartEvent,
  day,
  estimateTrade,
  findEvents,
  type History,
  monthLabel,
  monthTicks,
  type Point,
  pegSummary,
  span,
  type Trade,
  type TradeInput,
} from "@/lib/analysis/chart-history";
import { price, short, usd } from "@/lib/utils/format";

const GECKO = "#8dc63f";
const ROSE = "#fb7185";
const M = { top: 14, right: 58, bottom: 24, left: 6 };

const cache = new Map<string, Promise<History | null>>();
export function loadHistory(address: string, days: number): Promise<History | null> {
  const key = `${address}:${days}`;
  let p = cache.get(key);
  if (!p) {
    p = fetch(`/api/price-history?address=${address}&days=${days}`)
      .then((r) => (r.ok ? (r.json() as Promise<History>) : null))
      .catch(() => null);
    cache.set(key, p);
  }
  return p;
}

const tradeCache = new Map<string, Promise<TradeInput[]>>();
function loadTrades(token: string): Promise<TradeInput[]> {
  let p = tradeCache.get(token);
  if (!p) {
    p = fetch(`/api/trades?token=${token}`)
      .then((r) => (r.ok ? (r.json() as Promise<{ trades: TradeInput[] }>) : { trades: [] }))
      .then((j) => j.trades)
      .catch(() => []);
    tradeCache.set(token, p);
  }
  return p;
}

export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    setW(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

/** Nice round ticks for a linear or log axis. */
function ticks(lo: number, hi: number, log: boolean): number[] {
  if (log) {
    const out: number[] = [];
    for (let e = Math.floor(Math.log10(lo)); e <= Math.ceil(Math.log10(hi)); e++) {
      for (const m of [1, 2, 5]) {
        const v = m * 10 ** e;
        if (v >= lo && v <= hi) out.push(v);
      }
    }
    const step = Math.max(1, Math.ceil(out.length / 5));
    return out.filter((_, i) => i % step === 0);
  }
  const raw = (hi - lo) / 4;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-12; v += step) out.push(v);
  return out;
}

function axisPrice(v: number): string {
  if (v >= 1000) return `$${(v / 1000).toLocaleString("en-US", { maximumFractionDigits: 1 })}k`;
  if (v >= 1) return `$${v.toLocaleString("en-US", { maximumFractionDigits: 3 })}`;
  return `$${Number(v.toPrecision(2))}`;
}

function nearest(points: Point[], t: number): number {
  let lo = 0;
  let hi = points.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (points[mid][0] < t) lo = mid;
    else hi = mid;
  }
  return Math.abs(points[lo][0] - t) <= Math.abs(points[hi][0] - t) ? lo : hi;
}

function segDist(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax;
  const dy = by - ay;
  const len = dx * dx + dy * dy;
  const u = len ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len)) : 0;
  return Math.hypot(px - (ax + u * dx), py - (ay + u * dy));
}

const weight = (t: TradeInput) => Math.abs(t.realized) + t.missed;
const who = (t: TradeInput) => t.name ?? short(t.id);

/** "#1 of 25 by money missed", or the same by loss or profit, whichever says the most. */
function rankLine(t: Trade, all: Trade[]): string {
  const n = all.length;
  if (t.missed > 0) {
    const r = all.filter((x) => x.missed > t.missed).length + 1;
    return `#${r} of ${n} by money missed at the top`;
  }
  if (t.realized < 0) {
    const r = all.filter((x) => x.realized < t.realized).length + 1;
    return `#${r} of ${n} by money lost`;
  }
  const r = all.filter((x) => x.realized > t.realized).length + 1;
  return `#${r} of ${n} by profit taken`;
}

type Hover =
  | { kind: "trade"; id: string; x: number; y: number }
  | { kind: "point"; i: number; x: number; y: number }
  | { kind: "event"; e: ChartEvent; x: number; y: number };

export interface PriceChartProps {
  address: string;
  /** Traders to draw. Pass "fetch" to load the token's top traders on the client. */
  trades?: TradeInput[] | "fetch";
  focusId?: string;
  stable?: boolean;
  height?: number;
  /** Show 3M / 1Y / All buttons. Off when trades are drawn, which always use the full history. */
  ranges?: boolean;
  symbol?: string | null;
}

export function PriceChart({
  address,
  trades: tradesProp,
  focusId,
  stable = false,
  height = 260,
  ranges = false,
  symbol,
}: PriceChartProps) {
  const withTrades = tradesProp !== undefined;
  const [days, setDays] = useState(withTrades ? 1000 : 365);
  const [history, setHistory] = useState<History | null | undefined>(undefined);
  const [inputs, setInputs] = useState<TradeInput[]>(Array.isArray(tradesProp) ? tradesProp : []);
  const [hover, setHover] = useState<Hover | null>(null);
  const [listHover, setListHover] = useState<string | null>(null);
  const [showEvents, setShowEvents] = useState(false);
  const [wrap, width] = useWidth<HTMLDivElement>();

  useEffect(() => {
    let live = true;
    setHistory(undefined);
    loadHistory(address, days).then((h) => {
      if (live) setHistory(h);
    });
    return () => {
      live = false;
    };
  }, [address, days]);

  useEffect(() => {
    if (tradesProp !== "fetch") return;
    let live = true;
    loadTrades(address).then((t) => {
      if (live) setInputs(t);
    });
    return () => {
      live = false;
    };
  }, [address, tradesProp]);

  const points = history?.points ?? [];
  const trades = useMemo(
    () =>
      points.length
        ? inputs
            .map((t) => estimateTrade(points, t))
            .filter((t) => t.dated)
            .sort((a, b) => weight(b) - weight(a))
        : [],
    [points, inputs],
  );
  const events = useMemo(() => findEvents(points), [points]);
  const peg = stable ? pegSummary(points) : null;

  const plotW = Math.max(0, width - M.left - M.right);
  const plotH = height - M.top - M.bottom;

  const scale = useMemo(() => {
    if (points.length < 2 || plotW <= 0) return null;
    const t0 = points[0][0];
    const t1 = points[points.length - 1][0];
    let lo = Number.POSITIVE_INFINITY;
    let hi = 0;
    for (const p of points) {
      lo = Math.min(lo, p[1]);
      hi = Math.max(hi, p[1]);
    }
    for (const t of trades) {
      for (const v of [t.buyPrice, t.sellPrice]) {
        if (v && v > 0) {
          lo = Math.min(lo, v);
          hi = Math.max(hi, v);
        }
      }
    }
    if (stable) {
      lo = Math.min(lo, 0.995);
      hi = Math.max(hi, 1.005);
    }
    const log = !stable && hi / lo > 8;
    if (log) {
      lo /= 1.15;
      hi *= 1.15;
    } else {
      const pad = (hi - lo) * 0.08 || hi * 0.05;
      lo = Math.max(0, lo - pad);
      hi += pad;
    }
    const x = (t: number) => M.left + ((t - t0) / Math.max(1, t1 - t0)) * plotW;
    const y = log
      ? (v: number) =>
          M.top + plotH - ((Math.log(v) - Math.log(lo)) / (Math.log(hi) - Math.log(lo))) * plotH
      : (v: number) => M.top + plotH - ((v - lo) / (hi - lo)) * plotH;
    return { t0, t1, lo, hi, log, x, y };
  }, [points, trades, plotW, plotH, stable]);

  const activeId =
    hover?.kind === "trade"
      ? hover.id
      : (listHover ?? (focusId && trades.some((t) => t.id === focusId) ? focusId : null));

  if (history === undefined) {
    return (
      <div
        ref={wrap}
        className="animate-pulse rounded-2xl border border-zinc-800 bg-zinc-900/60"
        style={{ height }}
        role="status"
        aria-label="Loading price history"
      />
    );
  }
  if (!points.length || points.length < 2) {
    return (
      <div
        ref={wrap}
        className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5 text-sm text-zinc-400"
      >
        Price history isn't available for this token right now.
      </div>
    );
  }

  const s = scale;
  const line = s
    ? points
        .map((p, i) => `${i ? "L" : "M"}${s.x(p[0]).toFixed(1)},${s.y(p[1]).toFixed(1)}`)
        .join("")
    : "";
  const area = s
    ? `${line}L${s.x(s.t1).toFixed(1)},${M.top + plotH}L${s.x(s.t0).toFixed(1)},${M.top + plotH}Z`
    : "";
  const maxVol = Math.max(1, ...points.map((p) => p[2]));
  const barW = Math.max(1, plotW / points.length - 0.5);
  const maxW = Math.max(1, ...trades.map(weight));
  const shown = trades.slice(0, 25);
  const top = events.find((e) => e.kind === "top");
  const visibleEvents = showEvents ? events : top && withTrades ? [top] : [];

  const ends = (t: Trade) => {
    if (!s) return null;
    const bi = nearest(points, t.buyAt);
    const si = nearest(points, t.sellAt);
    return {
      ax: s.x(t.buyAt),
      ay: s.y(t.buyPrice ?? points[bi][1]),
      bx: s.x(t.sellAt),
      by: s.y(t.holding ? points[points.length - 1][1] : (t.sellPrice ?? points[si][1])),
    };
  };

  function onMove(e: PointerEvent<SVGSVGElement>) {
    if (!s) return;
    const r = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - r.left;
    const py = e.clientY - r.top;
    for (const ev of visibleEvents) {
      if (Math.hypot(px - s.x(ev.t), py - s.y(ev.price)) < 9) {
        setHover({ kind: "event", e: ev, x: px, y: py });
        return;
      }
    }
    let best: { id: string; d: number } | null = null;
    for (const t of shown) {
      const k = ends(t);
      if (!k) continue;
      const d = segDist(px, py, k.ax, k.ay, k.bx, k.by);
      if (d < 9 && (!best || d < best.d)) best = { id: t.id, d };
    }
    if (best) {
      setHover({ kind: "trade", id: best.id, x: px, y: py });
      return;
    }
    const t = s.t0 + ((px - M.left) / Math.max(1, plotW)) * (s.t1 - s.t0);
    setHover({ kind: "point", i: nearest(points, t), x: px, y: py });
  }

  const active = activeId ? trades.find((t) => t.id === activeId) : null;
  const tipTrade = hover?.kind === "trade" ? trades.find((t) => t.id === hover.id) : null;
  const multiYear = s ? new Date(s.t0).getUTCFullYear() !== new Date(s.t1).getUTCFullYear() : false;
  const list = shown.slice(0, 5);
  const focusExtra =
    focusId && !list.some((t) => t.id === focusId) ? trades.find((t) => t.id === focusId) : null;

  return (
    <div className="space-y-3">
      {peg ? (
        <p className="text-sm text-zinc-300">
          {peg.gapPct < 1
            ? `Held within ${peg.gapPct.toFixed(peg.gapPct < 0.1 ? 2 : 1)}% of $1`
            : `Strayed up to ${peg.gapPct.toFixed(1)}% from $1`}{" "}
          over this range. Lowest close {price(peg.low)} on {day(peg.lowAt)}.
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        {ranges && !withTrades
          ? (
              [
                [90, "3M"],
                [365, "1Y"],
                [1000, "All"],
              ] as const
            ).map(([d, label]) => (
              <button
                key={d}
                type="button"
                aria-pressed={days === d}
                onClick={() => setDays(d)}
                className={`rounded-full border px-2.5 py-1 text-xs transition-colors ${days === d ? "border-gecko text-gecko" : "border-zinc-700 text-zinc-400 hover:border-zinc-500 hover:text-zinc-200"}`}
              >
                {label}
              </button>
            ))
          : null}
        <button
          type="button"
          aria-pressed={showEvents}
          onClick={() => setShowEvents((v) => !v)}
          className={`rounded-full border px-2.5 py-1 text-xs transition-colors ${showEvents ? "border-amber-400/70 text-amber-200" : "border-zinc-700 text-zinc-400 hover:border-zinc-500 hover:text-zinc-200"}`}
        >
          Events <span className="text-zinc-500">experimental</span>
        </button>
      </div>

      <div
        ref={wrap}
        className="relative rounded-2xl border border-zinc-800 bg-zinc-950/60"
        style={{ height }}
      >
        {s ? (
          <svg
            width={width}
            height={height}
            className="block touch-none select-none"
            role="img"
            aria-label={`${symbol ?? "Token"} price from ${day(s.t0)} to ${day(s.t1)}${trades.length ? `, with ${trades.length} top traders' estimated trades` : ""}`}
            onPointerMove={onMove}
            onPointerDown={onMove}
            onPointerLeave={() => setHover(null)}
          >
            <defs>
              <linearGradient id={`fill-${address}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor={GECKO} stopOpacity="0.28" />
                <stop offset="1" stopColor={GECKO} stopOpacity="0" />
              </linearGradient>
            </defs>
            {ticks(s.lo, s.hi, s.log).map((v) => (
              <g key={v}>
                <line
                  x1={M.left}
                  x2={M.left + plotW}
                  y1={s.y(v)}
                  y2={s.y(v)}
                  stroke="#27272a"
                  strokeDasharray="2 4"
                />
                <text
                  x={M.left + plotW + 6}
                  y={s.y(v) + 4}
                  className="fill-zinc-500 text-[10px] tabular-nums"
                >
                  {axisPrice(v)}
                </text>
              </g>
            ))}
            {monthTicks(s.t0, s.t1, Math.max(2, Math.floor(plotW / 90))).map((t) => (
              <text
                key={t}
                x={s.x(t)}
                y={height - 7}
                textAnchor="middle"
                className="fill-zinc-500 text-[10px]"
              >
                {monthLabel(t, multiYear || new Date(t).getUTCMonth() === 0)}
              </text>
            ))}
            {points.map((p) =>
              p[2] > 0 ? (
                <rect
                  key={p[0]}
                  x={s.x(p[0]) - barW / 2}
                  width={barW}
                  y={M.top + plotH - (p[2] / maxVol) * plotH * 0.18}
                  height={(p[2] / maxVol) * plotH * 0.18}
                  fill="#3f3f46"
                  opacity="0.55"
                />
              ) : null,
            )}
            {stable ? (
              <g>
                <line
                  x1={M.left}
                  x2={M.left + plotW}
                  y1={s.y(1)}
                  y2={s.y(1)}
                  stroke="#e4e4e7"
                  strokeOpacity="0.55"
                  strokeDasharray="5 4"
                />
                <text x={M.left + 4} y={s.y(1) - 5} className="fill-zinc-300 text-[10px]">
                  $1.00
                </text>
              </g>
            ) : null}
            <path d={area} fill={`url(#fill-${address})`} />
            <path
              d={line}
              fill="none"
              stroke={GECKO}
              strokeWidth="1.6"
              strokeLinejoin="round"
              opacity={active ? 0.55 : 1}
            />

            {shown
              .slice()
              .reverse()
              .map((t) => {
                const k = ends(t);
                if (!k) return null;
                const up = t.realized >= 0;
                const c = up ? GECKO : ROSE;
                const on = t.id === activeId;
                const w = 1.2 + 4.5 * Math.sqrt(weight(t) / maxW);
                return (
                  <g
                    key={t.id}
                    className="motion-safe:transition-opacity motion-safe:duration-150"
                    opacity={activeId ? (on ? 1 : 0.12) : 0.7}
                  >
                    <line
                      x1={k.ax}
                      y1={k.ay}
                      x2={k.bx}
                      y2={k.by}
                      stroke={up ? "#d9f99d" : "#fecdd3"}
                      strokeWidth={w}
                      strokeLinecap="round"
                      strokeDasharray={t.holding ? "4 3" : undefined}
                      opacity={on ? 1 : 0.85}
                    />
                    <circle
                      cx={k.ax}
                      cy={k.ay}
                      r={on ? 4.5 : 3}
                      fill="#09090b"
                      stroke={c}
                      strokeWidth="1.6"
                    />
                    {t.holding ? null : <circle cx={k.bx} cy={k.by} r={on ? 4.5 : 3} fill={c} />}
                  </g>
                );
              })}

            {visibleEvents.map((ev) => {
              const color =
                ev.kind === "dump"
                  ? ROSE
                  : ev.kind === "volume"
                    ? "#fbbf24"
                    : ev.kind === "top"
                      ? "#f4f4f5"
                      : GECKO;
              const x = s.x(ev.t);
              const y = s.y(ev.price);
              return (
                <g key={`${ev.kind}-${ev.t}`}>
                  {ev.kind === "volume" ? (
                    <rect
                      x={x - 3.5}
                      y={y - 3.5}
                      width="7"
                      height="7"
                      transform={`rotate(45 ${x} ${y})`}
                      fill={color}
                    />
                  ) : (
                    <circle cx={x} cy={y} r="4" fill="#09090b" stroke={color} strokeWidth="2" />
                  )}
                  {ev.kind === "top" && !showEvents ? (
                    <text
                      x={x}
                      y={Math.max(10, y - 8)}
                      textAnchor="middle"
                      className="fill-zinc-300 text-[10px]"
                    >
                      Top {price(ev.price)}
                    </text>
                  ) : null}
                </g>
              );
            })}

            {hover?.kind === "point" ? (
              <g pointerEvents="none">
                <line
                  x1={s.x(points[hover.i][0])}
                  x2={s.x(points[hover.i][0])}
                  y1={M.top}
                  y2={M.top + plotH}
                  stroke="#52525b"
                />
                <circle
                  cx={s.x(points[hover.i][0])}
                  cy={s.y(points[hover.i][1])}
                  r="3.5"
                  fill={GECKO}
                />
              </g>
            ) : null}
          </svg>
        ) : null}

        {hover && s ? (
          <div
            className="pointer-events-none absolute z-10 w-max max-w-64 rounded-lg border border-zinc-700 bg-zinc-900/95 px-3 py-2 text-xs leading-relaxed text-zinc-300 shadow-lg"
            style={{
              left: Math.min(Math.max(8, hover.x + 12), Math.max(8, width - 260)),
              top: Math.min(Math.max(8, hover.y + 12), height - 96),
            }}
          >
            {hover.kind === "point" ? (
              <>
                <p className="text-zinc-400">{day(points[hover.i][0])}</p>
                <p className="font-semibold text-zinc-100 tabular-nums">
                  {price(points[hover.i][1])}
                </p>
                {points[hover.i][2] > 0 ? (
                  <p className="text-zinc-500">Volume {usd(points[hover.i][2])}</p>
                ) : null}
              </>
            ) : hover.kind === "event" ? (
              <>
                <p className="font-semibold text-zinc-100">{hover.e.label}</p>
                <p className="text-zinc-400">
                  {day(hover.e.t)} at {price(hover.e.price)}
                </p>
              </>
            ) : tipTrade ? (
              <TradeTip t={tipTrade} all={trades} />
            ) : null}
          </div>
        ) : null}
      </div>

      {withTrades && trades.length ? (
        <ol className="space-y-1 text-sm">
          {[...list, ...(focusExtra ? [focusExtra] : [])].map((t) => (
            <li key={t.id}>
              <button
                type="button"
                onPointerEnter={() => setListHover(t.id)}
                onPointerLeave={() => setListHover(null)}
                onFocus={() => setListHover(t.id)}
                onBlur={() => setListHover(null)}
                className={`flex w-full flex-wrap items-center gap-x-3 gap-y-0.5 rounded-lg px-2 py-1.5 text-left sm:flex-nowrap transition-colors hover:bg-zinc-800/70 focus-visible:outline-2 focus-visible:outline-gecko ${t.id === activeId ? "bg-zinc-800/70" : ""}`}
              >
                <span
                  className={`size-2 shrink-0 rounded-full ${t.realized >= 0 ? "bg-gecko" : "bg-rose-400"}`}
                />
                <span className="min-w-0 flex-1 truncate font-mono text-xs text-zinc-200 sm:w-28 sm:flex-none">
                  {who(t)}
                </span>
                <span className="order-last w-full pl-5 text-xs text-zinc-400 sm:order-none sm:w-auto sm:flex-1 sm:pl-0">
                  {t.holding ? `from ${day(t.buyAt)}, still holding` : span(t.buyAt, t.sellAt)}
                </span>
                <span
                  className={`text-xs tabular-nums ${t.realized >= 0 ? "text-gecko" : "text-rose-300"}`}
                >
                  {usd(t.realized, { sign: true })}
                </span>
                {t.missed > 0 ? (
                  <span className="whitespace-nowrap text-right text-xs tabular-nums text-rose-300 sm:min-w-24">
                    {usd(t.missed)} missed
                  </span>
                ) : null}
              </button>
            </li>
          ))}
        </ol>
      ) : null}

      <p className="text-xs text-zinc-500">
        {withTrades && trades.length
          ? "Dates are estimates: CoinGecko gives each trader's average buy and sell price, so each trade is placed where the price matched them. "
          : ""}
        {showEvents ? "Events come from the price and volume alone, not from news. " : ""}
        Daily prices from CoinGecko
        {history?.origin === "onchain" || history?.origin === "pool" ? " onchain data" : ""}.
      </p>
    </div>
  );
}

export function TradeTip({ t, all }: { t: Trade; all: Trade[] }) {
  return (
    <>
      <p className="font-mono font-semibold text-zinc-100">{who(t)}</p>
      <p>
        Bought around {day(t.buyAt)}
        {t.buyPrice ? ` at ${price(t.buyPrice)}` : ""}
      </p>
      <p>
        {t.holding
          ? "Still holding most of it"
          : `Sold around ${day(t.sellAt)}${t.sellPrice ? ` at ${price(t.sellPrice)}` : ""}`}
      </p>
      <p className={t.realized >= 0 ? "text-gecko" : "text-rose-300"}>
        {t.realized >= 0
          ? `Took home ${usd(t.realized, { sign: true })}`
          : `Lost ${usd(-t.realized)}`}
      </p>
      {t.missed > 0 ? <p className="text-rose-300">Missed {usd(t.missed)} at the top</p> : null}
      <p className="text-zinc-500">{rankLine(t, all)}</p>
    </>
  );
}
