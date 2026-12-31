import type { AskedJob } from './run.ts';

const MOST = 120;

const count = (photos: number): string => (photos === 1 ? '1 photo' : `${photos} photos`);

/** What was sent to be read: its link, else how it starts, else how many photos there were. */
function source(asked: Extract<AskedJob, { job: 'capture' }>): string {
  const photos = asked.images?.length ?? (asked.image ? 1 : 0);
  return asked.context.link ?? (photos > 0 ? count(photos) : asked.text);
}

/**
 * What was asked, short enough for one row of a list, so that a person who comes back can tell
 * which thing is still being done. It stays in the private store.
 */
export function inFewWords(asked: AskedJob): string {
  const words = (asked.job === 'capture' ? source(asked) : asked.text).trim();
  const [first = ''] = words.split('\n');
  return first.length > MOST ? `${first.slice(0, MOST - 1)}…` : first;
}
