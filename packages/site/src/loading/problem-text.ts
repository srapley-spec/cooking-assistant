import { ApiFailure, type FailureCode } from '../api/client.ts';

const PROBLEMS: Partial<Record<FailureCode, string>> = {
  offline: 'Can’t reach the app. Check the connection and try again.',
  'not-found': 'This is not here any more.',
  conflict: 'Someone else changed this first. Their version is shown now.',
  'rate-limited': 'Too many tries. Wait a little, then try again.',
  unauthorised: 'This device is signed out.',
};
const OTHER_PROBLEM = 'Something went wrong. Try again.';

/** What to tell the person. The Worker's own words are used where it is explaining their input. */
export function problemText(error: unknown): string {
  if (!(error instanceof ApiFailure)) return OTHER_PROBLEM;
  if (error.code === 'invalid') return error.message;
  return PROBLEMS[error.code] ?? OTHER_PROBLEM;
}
