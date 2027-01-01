/** The list of what a simulated cook has to show, and which meals each one is asked of. */
import list from '../../../../tests/simulate/expectations.json';
import type { Meal } from './meals.ts';
import type { Transcript } from './transcript.ts';

export interface Expectation {
  id: string;
  says: string;
  /** Only meals of these kinds. */
  kinds?: string[];
  /** Only meals of one dish. */
  dishes?: string;
  /** Only meals with, or without, a step cooked to a temperature. */
  probes?: boolean;
  /** Only meals whose pretend cook is as fast as the recipe allows. */
  keepsUp?: boolean;
}

export const expectations: Expectation[] = list.expectations;

const hasProbe = ({ recipes }: Transcript) =>
  recipes.some(({ steps }) => steps.some(({ kind }) => kind === 'probe'));

const keepsUp = ({ pace }: Meal) => pace <= 1;

/** Whether this is asked of this meal. */
export function applies(expectation: Expectation, transcript: Transcript): boolean {
  const { meal } = transcript;
  const { kinds, dishes, probes, keepsUp: onlyKeepingUp } = expectation;
  return (
    (kinds?.includes(meal.kind) ?? true) &&
    (dishes === undefined || meal.dishes.length === 1) &&
    (probes === undefined || probes === hasProbe(transcript)) &&
    (onlyKeepingUp === undefined || keepsUp(meal))
  );
}
