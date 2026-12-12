import { chainOf } from "@/lib/address";
import { short, usd } from "@/lib/format";
import { paperTier } from "@/lib/paper";
import { hall, traderRow } from "./halls";
import { myStats } from "./mystats";

/**
 * Share cards. One slug names one moment, and the same data feeds the share page, its preview
 * image and the download:
 *   /s/regret/{wallet}/{token}   sold too early
 *   /s/joy/{wallet}/{token}      a big win
 *   /s/bags/{wallet}/{token}     a big loss
 *   /s/token/{token}             the token's biggest paper hands trade
 *   /s/wallet/{wallet}           a wallet's record (Solana or EVM)
 *   /s/home                      the current #1 in the Hall of Regret
 */

export type ShareKind = "regret" | "joy" | "bags" | "token" | "wallet" | "home";

export interface ShareCard {
  kind: ShareKind;
  tone: "good" | "bad";
  /** Small line above the number. */
  kicker: string;
  /** The headline number, formatted. */
  value: string;
  /** Raw value for the count-up. */
  amount: number;
  /** One sentence under the number. */
  caption: string;
  facts: Array<{ label: string; value: string }>;
  symbol: string | null;
  image: string | null;
  wallet: string | null;
  /** Page in the app this moment comes from. */
  source: string;
  /** Search words for a reaction GIF. */
  gif: string;
  /** Text for a post. */
  post: string;
  /** True when dates or numbers lean on average prices. */
  estimated: boolean;
  /** A wallet's paper hands score, like "62/100" and "Paper hands". */
  badge?: { value: string; label: string } | null;
}

const SOL = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export async function shareCard(slug: string[]): Promise<ShareCard | null> {
  const [kind, a, b] = slug;
  if (kind === "home") {
    const [top] = await hall("regret", undefined, 1);
    return top ? tradeCard("home", top.wallet, top.token) : null;
  }
  if (kind === "token" && a && SOL.test(a)) {
    const [top] = await hall("regret", a, 1);
    return top ? tradeCard("token", top.wallet, top.token) : null;
  }
  if ((kind === "regret" || kind === "joy" || kind === "bags") && a && b) {
    return SOL.test(a) && SOL.test(b) ? tradeCard(kind, a, b) : null;
  }
  if (kind === "wallet" && a && chainOf(a)) return walletCard(a);
  return null;
}

/** The share link for a hall row. */
export function sharePath(kind: "regret" | "joy" | "bags", wallet: string, token: string) {
  return `/s/${kind}/${wallet}/${token}`;
}

async function tradeCard(
  kind: "regret" | "joy" | "bags" | "token" | "home",
  wallet: string,
  token: string,
): Promise<ShareCard | null> {
  const r = await traderRow(wallet, token);
  if (!r) return null;
  const sym = r.symbol ? `$${r.symbol.replace(/^\$/, "")}` : "this token";
  const who = r.label ?? short(wallet);
  const common = {
    symbol: r.symbol,
    image: r.image,
    wallet,
    source: `/token/${token}`,
    estimated: false,
  };

  if (kind === "joy") {
    const p = r.realized_pnl_usd ?? 0;
    return {
      ...common,
      kind,
      tone: "good",
      kicker: `${who} cashed out on ${sym}`,
      value: usd(p, { sign: true }),
      amount: p,
      caption: `Put in ${usd(r.buy_usd)}, took out ${usd(r.sell_usd)}.`,
      facts: [
        { label: "Put in", value: usd(r.buy_usd) },
        { label: "Took out", value: usd(r.sell_usd) },
        { label: "Profit", value: usd(p, { sign: true }) },
      ],
      gif: "money rain",
      post: `${who} turned ${usd(r.buy_usd)} of ${sym} into ${usd(r.sell_usd)}.`,
    };
  }
  if (kind === "bags") {
    return {
      ...common,
      kind,
      tone: "bad",
      kicker: `${who} is holding the bag on ${sym}`,
      value: usd(r.total),
      amount: r.total,
      caption: `Put in ${usd(r.buy_usd)}, took out ${usd(r.sell_usd)}, and the rest is down.`,
      facts: [
        { label: "Put in", value: usd(r.buy_usd) },
        { label: "Took out", value: usd(r.sell_usd) },
        { label: "Down", value: usd(Math.abs(r.total)) },
      ],
      gif: "this is fine",
      post: `${who} is down ${usd(Math.abs(r.total))} on ${sym}.`,
    };
  }
  // regret, token and home all show the paper hands moment.
  const top = (r.sell_amount ?? 0) * (r.ath_usd ?? 0);
  const missed = Math.max(0, r.regret);
  return {
    ...common,
    kind,
    tone: "bad",
    kicker:
      kind === "token"
        ? `Biggest paper hands on ${sym}`
        : kind === "home"
          ? `#1 in the Hall of Regret: ${sym}`
          : `${who} sold ${sym} too early`,
    value: usd(missed),
    amount: missed,
    caption: `Sold for ${usd(r.sell_usd)}. At the all-time high, the same tokens were worth ${usd(top)}.`,
    facts: [
      { label: "Sold for", value: usd(r.sell_usd) },
      { label: "Profit taken", value: usd(r.realized_pnl_usd, { sign: true }) },
      { label: "Worth at the top", value: usd(top) },
    ],
    gif: "facepalm",
    post: `Sold ${sym} for ${usd(r.sell_usd)}. At the top it was worth ${usd(top)}. Paper hands.`,
  };
}

async function walletCard(wallet: string): Promise<ShareCard | null> {
  const s = await myStats(wallet);
  if (!s || s.tokens === 0) return null;
  const total = s.realized + s.unrealized;
  const good = total >= 0;
  const win = s.winRate === null ? "n/a" : `${Math.round(s.winRate * 100)}%`;
  return {
    kind: "wallet",
    tone: good ? "good" : "bad",
    kicker: `${short(wallet)}'s trading record`,
    value: usd(total, { sign: true }),
    amount: total,
    caption: `${s.tokens} tokens traded, ${s.wins} of ${s.closed} sold at a profit.`,
    facts: [
      { label: "Profit taken", value: usd(s.realized, { sign: true }) },
      { label: "Win rate", value: win },
      { label: "Sold too early", value: usd(s.missed) },
    ],
    symbol: null,
    image: null,
    wallet,
    source: `/me?wallet=${wallet}`,
    gif: good ? "stonks" : "crying laughing",
    post: `This wallet's onchain record: ${usd(total, { sign: true })} with a ${win} win rate${
      s.paper ? ` and a paper hands score of ${s.paper.score}/100` : ""
    }.`,
    estimated: false,
    badge: s.paper
      ? {
          value: `${s.paper.score}/100`,
          label: `paper hands score, ${paperTier(s.paper.score).toLowerCase()}`,
        }
      : null,
  };
}
