/** What is known to fail (tests/simulate/known-failures.json), and what a cook failed beyond it. */
import known from '../../../../tests/simulate/known-failures.json';
import { judge, type Result } from './checks.ts';
import type { Transcript } from './transcript.ts';

/** What a meal is known to fail. */
/** Typed here, because the list can be empty. */
const failures: { meal: string; expectation: string }[] = known.failures;

export const knownFor = (meal: string): string[] =>
  failures.filter((failure) => failure.meal === meal).map(({ expectation }) => expectation);

export const inWords = ({ id, says, wrong }: Result): string =>
  `${id}: ${says}\n  ${wrong.join('\n  ')}`;

/** What a cook failed that its meal is not known to fail. */
export function newFailures(transcript: Transcript): Result[] {
  const expected = knownFor(transcript.meal.id);
  return judge(transcript).filter(({ id, wrong }) => wrong.length > 0 && !expected.includes(id));
}
