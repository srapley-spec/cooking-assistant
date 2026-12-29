import { ApiFailure, type FailureCode } from '../api/client.ts';
import { DeviceRefusal } from '../platform/index.ts';

/** Words of the screen's own, or `asSaid` to show the Worker's. */
export type ProblemWords = Partial<Record<FailureCode, string | ((said: string) => string)>>;

/** For a request where one kind of failure has several reasons, and the Worker says which. */
export const asSaid = (said: string): string => said;

const PROBLEMS: Partial<Record<FailureCode, string>> = {
  offline: 'Can’t reach the app. Check the connection and try again.',
  'not-found': 'This is not here any more.',
  conflict: 'Someone else changed this first. Their version is shown now.',
  'rate-limited': 'Too many tries. Wait a little, then try again.',
  unauthorised: 'This device is signed out.',
  'cap-reached': 'The assistant has used this month’s allowance. Everything else still works.',
};
const OTHER_PROBLEM = 'Something went wrong. Try again.';

/**
 * What to tell the person. The Worker's own words are used where it is explaining their input.
 * `words` are for a screen where a failure means something more particular.
 */
export function problemText(error: unknown, words: ProblemWords = {}): string {
  if (error instanceof DeviceRefusal) return error.message;
  if (!(error instanceof ApiFailure)) return OTHER_PROBLEM;
  const particular = words[error.code];
  if (typeof particular === 'function') return particular(error.message);
  if (particular !== undefined) return particular;
  if (error.code === 'invalid') {
    return [error.message, ...error.details.map(({ message }) => message)].join('. ');
  }
  return PROBLEMS[error.code] ?? OTHER_PROBLEM;
}
