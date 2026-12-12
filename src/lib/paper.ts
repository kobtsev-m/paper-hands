/**
 * The paper hands score: of what a wallet's sold tokens are worth at today's price, the share it
 * gave up by selling. 0 means every sale got at least today's value. 100 means it sold for almost
 * nothing next to today's value. Tokens without a price today are left out.
 */
export interface PaperScore {
  score: number;
  /** What the wallet got for the tokens counted. */
  got: number;
  /** What the same tokens are worth at today's price. */
  worth: number;
  /** Sold tokens counted in the score. */
  tokens: number;
}

export function paperScore(
  sold: Array<{ sellUsd: number; missed: number | null }>,
): PaperScore | null {
  const priced = sold.filter((x) => x.sellUsd > 0 && x.missed !== null);
  if (priced.length === 0) return null;
  const got = priced.reduce((s, x) => s + x.sellUsd, 0);
  const gaveUp = priced.reduce((s, x) => s + Math.max(0, x.missed ?? 0), 0);
  const worth = priced.reduce((s, x) => s + x.sellUsd + (x.missed ?? 0), 0);
  if (got + gaveUp <= 0) return null;
  return {
    score: Math.round((100 * gaveUp) / (got + gaveUp)),
    got,
    worth: Math.max(0, worth),
    tokens: priced.length,
  };
}

export function paperTier(score: number): string {
  if (score < 15) return "Clean exits";
  if (score < 40) return "Steady hands";
  if (score < 70) return "Paper hands";
  return "Tissue paper hands";
}
