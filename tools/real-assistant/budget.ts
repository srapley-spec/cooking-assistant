/**
 * The money side of asking the real assistant in the checks: what a call costs, what it could cost
 * at worst, and whether a run may start. Nothing here estimates in the run's favour.
 */
export interface Prices {
  /** US dollars for a million tokens. */
  input: number;
  output: number;
}

export interface Usage {
  inputTokens: number;
  outputTokens: number;
}

const MILLION = 1_000_000;

export const costOf = ({ inputTokens, outputTokens }: Usage, prices: Prices): number =>
  (inputTokens * prices.input + outputTokens * prices.output) / MILLION;

/**
 * The most a call can cost before it is made. No token is shorter than one character, so the
 * characters sent are a ceiling on the tokens read.
 */
export const worstCost = (
  { inputCharacters, maxOutputTokens }: { inputCharacters: number; maxOutputTokens: number },
  prices: Prices,
): number => costOf({ inputTokens: inputCharacters, outputTokens: maxOutputTokens }, prices);

/**
 * Why a run may not even look at the month, or null. "Re-run jobs" starts the same run again under
 * the same id, so the month's count could not see what its earlier attempts spent.
 */
export const whyNotThisRun = (attempt: string | undefined): string | null =>
  attempt === '1'
    ? null
    : 'This is a run started again with "Re-run jobs". Nothing was asked: start a new run from the Actions page, so that what this one spent is counted.';

export interface Budget {
  monthlyCapUSD: number;
  runCeilingUSD: number;
}

/** What each earlier run of the month cost. `null` is a run that left no record. */
export type Earlier = (number | null)[];

/** The month so far, with every run that left no record counted at the ceiling. */
export const spentThisMonth = (earlier: Earlier, { runCeilingUSD }: Budget): number =>
  earlier.reduce<number>((sum, cost) => sum + (cost ?? runCeilingUSD), 0);

/** A run may start only if the month stays under the cap even when this run goes to its ceiling. */
export function mayStart(earlier: Earlier, budget: Budget): { allowed: boolean; spent: number } {
  const spent = spentThisMonth(earlier, budget);
  return { allowed: spent + budget.runCeilingUSD <= budget.monthlyCapUSD, spent };
}

/**
 * Counts one run's money. A call is let through only if the run would stay under its ceiling with
 * that call at its worst, and that worst is held until the call says what it really used. A call
 * that never reports back keeps its worst.
 */
export function meter(ceilingUSD: number, prices: Prices) {
  let settled = 0;
  const held = new Map<string, number>();
  const heldNow = () => [...held.values()].reduce((sum, one) => sum + one, 0);
  return {
    spent: () => settled + heldNow(),
    refused: 0,
    may(id: string, call: { inputCharacters: number; maxOutputTokens: number }): boolean {
      const worst = worstCost(call, prices);
      // Anything that is not a number is refused: a sum with one in it would allow everything.
      if (!Number.isFinite(worst) || worst < 0 || settled + heldNow() + worst > ceilingUSD) {
        this.refused += 1;
        return false;
      }
      held.set(id, worst);
      return true;
    },
    used(id: string, usage: Usage): void {
      const cost = costOf(usage, prices);
      // A call that does not say what it used in numbers keeps its worst.
      if (!Number.isFinite(cost) || cost < 0 || !held.delete(id)) return;
      settled += cost;
    },
  };
}
