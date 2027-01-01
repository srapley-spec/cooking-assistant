/** Ends a cook. Whoever asks, the app or an assistant, the same things happen. */
import { unwrap } from '../live/outcome.ts';
import { cookObject } from '../store/cooks.ts';
import type { Env } from '../env.ts';
import { tryToMarkWhatWasCooked } from './first-time.ts';

/** The cook is over whatever happens after the first line. */
export async function finishCook(env: Env, id: string) {
  const cook = unwrap(await cookObject(env, id).finish());
  if (!cook.prepOnly) await tryToMarkWhatWasCooked(env, id);
  return cook;
}
