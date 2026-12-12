import Link from "next/link";
import { DealList, HallList } from "@/components/halls/hall-list";
import { PaperHandOfDay } from "@/components/home/day-pick";
import { Hero } from "@/components/home/hero";
import { EstimateNote, inputCls } from "@/components/ui/primitives";
import { type Hall, hall, paperHandOfDay, pipelineStatus, recentDeals } from "@/lib/data/halls";
import { ago } from "@/lib/utils/format";

export const dynamic = "force-dynamic";

const TABS = [
  {
    id: "regret",
    label: "Hall of Regret",
    blurb: "Took a profit, far below the all-time high. Same tokens, priced at the top.",
  },
  { id: "joy", label: "Hall of Joy", blurb: "The biggest profits actually taken off the table." },
  { id: "bags", label: "Bag holders", blurb: "The biggest losses, sold or still held." },
  {
    id: "deals",
    label: "Recent deals",
    blurb: "Trades over $1k in the last 7 days, scored at today's price.",
  },
] as const;

type Tab = (typeof TABS)[number]["id"];

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; q?: string }>;
}) {
  const sp = await searchParams;
  const tab: Tab = TABS.some((t) => t.id === sp.tab) ? (sp.tab as Tab) : "regret";
  const q = sp.q?.trim() || undefined;
  const [status, rows, deals, top, pick] = await Promise.all([
    pipelineStatus(),
    tab === "deals" ? Promise.resolve([]) : hall(tab as Hall, q),
    tab === "deals" ? recentDeals(q) : Promise.resolve([]),
    hall("regret", undefined, 1).then((r) => r[0] ?? null),
    paperHandOfDay().catch(() => null),
  ]);
  const active = TABS.find((t) => t.id === tab) ?? TABS[0];
  const empty = tab === "deals" ? deals.length === 0 : rows.length === 0;
  const href = (id: string) => `/?tab=${id}${q ? `&q=${encodeURIComponent(q)}` : ""}`;

  return (
    <>
      <div className="space-y-3">
        <Hero top={top} />
        {pick ? <PaperHandOfDay pick={pick} /> : null}
      </div>

      <div className="space-y-4">
        <form action="/#halls" id="halls" className="flex scroll-mt-24 gap-2">
          <input type="hidden" name="tab" value={tab} />
          <input
            name="q"
            defaultValue={q}
            placeholder="Search a wallet, a name, or a token like WIF"
            className={inputCls}
          />
          {q ? (
            <Link
              href={href(tab).replace(/&q=.*/, "")}
              className="self-center px-2 text-sm text-zinc-400"
            >
              Clear
            </Link>
          ) : null}
        </form>

        <nav className="flex flex-wrap gap-2">
          {TABS.map((t) => (
            <Link
              key={t.id}
              href={href(t.id)}
              className={`rounded-full px-3 py-1.5 text-sm transition ${t.id === tab ? "bg-gecko font-semibold text-zinc-950" : "border border-zinc-700 text-zinc-300 hover:border-zinc-500"}`}
            >
              {t.label}
            </Link>
          ))}
        </nav>

        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-zinc-400">{active.blurb}</p>
            {tab !== "deals" ? <EstimateNote /> : null}
          </div>
          {empty ? (
            <div className="rounded-2xl border border-dashed border-zinc-700 p-8 text-center text-sm text-zinc-400">
              {q
                ? `Nothing matches "${q}" yet.`
                : "Collecting data from CoinGecko. New tokens are added every few minutes."}
            </div>
          ) : tab === "deals" ? (
            <DealList rows={deals} />
          ) : (
            <HallList kind={tab as Hall} rows={rows} />
          )}
        </section>
      </div>

      <footer className="space-y-1 text-xs text-zinc-500">
        {status ? (
          <p>
            {status.tokens} tokens, {status.traders.toLocaleString("en-US")} wallet positions and{" "}
            {status.deals.toLocaleString("en-US")} trades stored. Last update {ago(status.lastTick)}
            . Addresses are shortened, and only wallets CoinGecko labels publicly get a name.
          </p>
        ) : null}
      </footer>
    </>
  );
}
