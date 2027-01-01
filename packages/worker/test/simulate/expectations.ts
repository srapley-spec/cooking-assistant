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
  /** Only meals whose pretend cook adds a timer of their own. */
  addsTimer?: boolean;
  /** Only meals whose pretend cook skips a step. */
  skips?: boolean;
}

export const expectations: Expectation[] = list.expectations;

const hasProbe = ({ recipes }: Transcript) =>
  recipes.some(({ steps }) => steps.some(({ kind }) => kind === 'probe'));

const keepsUp = ({ pace }: Meal) => pace <= 1;

/** Each way an expectation can be asked of only some meals: whether this meal is one of them. */
const asked: ((expectation: Expectation, transcript: Transcript) => boolean)[] = [
  ({ kinds }, { meal }) => kinds?.includes(meal.kind) ?? true,
  ({ dishes }, { meal }) => dishes === undefined || meal.dishes.length === 1,
  ({ probes }, transcript) => probes === undefined || probes === hasProbe(transcript),
  ({ keepsUp: only }, { meal }) => only === undefined || keepsUp(meal),
  ({ addsTimer }, { meal }) => addsTimer === undefined || meal.addsTimer !== undefined,
  ({ skips }, { meal }) => skips === undefined || (meal.skips ?? []).length > 0,
];

/** Whether this is asked of this meal. */
export const applies = (expectation: Expectation, transcript: Transcript): boolean =>
  asked.every((isAsked) => isAsked(expectation, transcript));
