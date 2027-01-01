/** What a cook at its own pace adds to the shapes of a live cook (`pace.ts`). */

/** By the clock, or as the cook gets to each step. Left out, it is by the clock. */
export type CookPace = 'own' | 'clock';

export interface Startable {
  /** At the cook's own pace: when somebody said that this timer or roast had begun. */
  startedAt?: string;
}

/** How long after its time a step counts as passed and not confirmed. Data, not code. */
export interface OverdueRule {
  overdueAfterMinutes: number;
  /** At the cook's own pace, no step counts as begun until somebody says so. */
  pace?: CookPace;
}
