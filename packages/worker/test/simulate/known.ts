/** What is known to fail (tests/simulate/known-failures.json), and what a cook failed beyond it. */
import known from '../../../../tests/simulate/known-failures.json';
import { judge, type Result } from './checks.ts';
import { isOwnPace, type Transcript } from './transcript.ts';

interface Known {
  meal: string;
  expectation: string;
  /** Set when a way of cooking mends it: the line holds only for cooks that do not go that way. */
  until?: string;
}
const failures: Known[] = known.failures;

/** What a meal is known to fail, for a cook that went at its own pace or by the clock. */
export const knownFor = (meal: string, atOwnPace: boolean): string[] =>
  failures
    .filter((failure) => failure.meal === meal && !(atOwnPace && failure.until === 'own-pace'))
    .map(({ expectation }) => expectation);

export const inWords = ({ id, says, wrong }: Result): string =>
  `${id}: ${says}\n  ${wrong.join('\n  ')}`;

/** What a cook failed that its meal is not known to fail. */
export function newFailures(transcript: Transcript): Result[] {
  const expected = knownFor(transcript.meal.id, isOwnPace(transcript.first));
  return judge(transcript).filter(({ id, wrong }) => wrong.length > 0 && !expected.includes(id));
}
