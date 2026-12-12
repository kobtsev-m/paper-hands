/** Turns CoinGecko onchain data + Solana mint data into plain-language checks a newcomer can read. */

export type Level = "good" | "warn" | "bad";

export interface Check {
  level: Level;
  title: string;
  detail: string;
}

export interface RiskInput {
  symbol: string;
  liquidityUsd: number | null;
  volume24Usd: number | null;
  change24Pct: number | null;
  poolAgeDays: number | null;
  gtScore: number | null;
  top10Pct: number | null;
  holders: number | null;
  mintAuthority: string | null;
  freezeAuthority: string | null;
  isStablecoin: boolean;
}

const usd = (n: number) =>
  n >= 1e6
    ? `$${(n / 1e6).toFixed(1)}M`
    : n >= 1e3
      ? `$${(n / 1e3).toFixed(0)}k`
      : `$${n.toFixed(0)}`;

export function assess(t: RiskInput): { verdict: Level; headline: string; checks: Check[] } {
  const checks: Check[] = [];

  if (t.liquidityUsd !== null) {
    checks.push(
      t.liquidityUsd < 25_000
        ? {
            level: "bad",
            title: "Very little money in the trading pools",
            detail: `Only ${usd(t.liquidityUsd)} of liquidity. Selling even a small amount could move the price a lot, or you may not be able to sell at all.`,
          }
        : t.liquidityUsd < 250_000
          ? {
              level: "warn",
              title: "Thin trading pools",
              detail: `${usd(t.liquidityUsd)} of liquidity. Fine for small buys, painful for big ones.`,
            }
          : {
              level: "good",
              title: "Deep trading pools",
              detail: `${usd(t.liquidityUsd)} of liquidity, so you can buy and sell without moving the price much.`,
            },
    );
  }

  if (t.mintAuthority) {
    checks.push(
      t.isStablecoin
        ? {
            level: "good",
            title: "Issuer can create new coins",
            detail: "Normal for a stablecoin: the issuer mints when people deposit dollars.",
          }
        : {
            level: "bad",
            title: "Someone can still print more of this token",
            detail:
              "The creator kept the power to mint new tokens, which can dilute everyone who holds it.",
          },
    );
  } else if (t.mintAuthority === null) {
    checks.push({
      level: "good",
      title: "Supply is fixed",
      detail: "Nobody can mint more of this token.",
    });
  }

  if (t.freezeAuthority) {
    checks.push(
      t.isStablecoin
        ? {
            level: "warn",
            title: "Issuer can freeze balances",
            detail:
              "Common for regulated stablecoins, but it means a wallet's balance can be frozen.",
          }
        : {
            level: "bad",
            title: "Your tokens could be frozen",
            detail:
              "The creator can freeze this token in your wallet so you can't sell it. A classic trap.",
          },
    );
  }

  if (t.top10Pct !== null) {
    checks.push(
      t.top10Pct > 60
        ? {
            level: "bad",
            title: "A few wallets own most of it",
            detail: `The top 10 holders have ${t.top10Pct.toFixed(0)}%. If they sell, the price can collapse.`,
          }
        : t.top10Pct > 40 && t.isStablecoin
          ? {
              level: "good",
              title: "Large holders, as usual for a stablecoin",
              detail: `The top 10 holders have ${t.top10Pct.toFixed(0)}%. For a stablecoin these are usually exchanges and lending pools, and the price is tied to the dollar, so it matters less.`,
            }
          : t.top10Pct > 40
            ? {
                level: "warn",
                title: "Ownership is fairly concentrated",
                detail: `The top 10 holders have ${t.top10Pct.toFixed(0)}%.`,
              }
            : {
                level: "good",
                title: "Ownership is spread out",
                detail: `The top 10 holders have ${t.top10Pct.toFixed(0)}%${t.holders ? ` across ${t.holders.toLocaleString()} holders` : ""}.`,
              },
    );
  }

  // Pool age is not token age: a stablecoin's busiest pool can be days old while the coin is years old.
  if (t.poolAgeDays !== null && t.poolAgeDays < 7 && !t.isStablecoin) {
    checks.push({
      level: "warn",
      title: "Brand new",
      detail: `Its main pool is ${t.poolAgeDays < 1 ? "less than a day" : `${Math.floor(t.poolAgeDays)} days`} old. Most new tokens go to zero.`,
    });
  }

  if (t.change24Pct !== null && Math.abs(t.change24Pct) > 50) {
    checks.push({
      level: "warn",
      title: "Wild price swings",
      detail: `${t.change24Pct > 0 ? "Up" : "Down"} ${Math.abs(t.change24Pct).toFixed(0)}% in 24 hours. Buying into a spike is how most people lose money.`,
    });
  }

  if (t.gtScore !== null) {
    checks.push(
      t.gtScore < 40
        ? {
            level: "warn",
            title: `Low trust score (${t.gtScore.toFixed(0)}/100)`,
            detail:
              "CoinGecko's GeckoTerminal score, which weighs liquidity, holders, age and token info, is low.",
          }
        : {
            level: "good",
            title: `Trust score ${t.gtScore.toFixed(0)}/100`,
            detail: "CoinGecko's GeckoTerminal score looks healthy.",
          },
    );
  }

  const bad = checks.filter((c) => c.level === "bad").length;
  const warn = checks.filter((c) => c.level === "warn").length;
  const verdict: Level = bad > 0 ? "bad" : warn > (t.isStablecoin ? 2 : 1) ? "warn" : "good";
  const stableNote = checks.some((c) => c.title === "Issuer can freeze balances")
    ? " Like most regulated stablecoins, its issuer can freeze balances."
    : "";
  const headline =
    verdict === "bad"
      ? `High risk. ${bad} serious red flag${bad > 1 ? "s" : ""} on ${t.symbol}.`
      : verdict === "warn"
        ? `Be careful with ${t.symbol}. A few things to know first.`
        : t.isStablecoin
          ? `${t.symbol} is a known stablecoin, tied to the dollar.${stableNote}`
          : `${t.symbol} looks like an established token. Nothing stands out.`;
  checks.sort(
    (a, b) => ["bad", "warn", "good"].indexOf(a.level) - ["bad", "warn", "good"].indexOf(b.level),
  );
  return { verdict, headline, checks };
}
