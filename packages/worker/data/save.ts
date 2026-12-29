/** The one way anything reaches the data repository. */
import { addCommit, MovedOn, type NewFile } from '../adapters/github.ts';
import { ApiError } from '../api/api-error.ts';
import config from '../config/data-repository.json';
import type { Env } from '../env.ts';
import { keepCommitted, matchRepository } from './copy.ts';
import { copiedLibrary, type Library } from './library.ts';

export interface Change {
  /** What changed, for the commit message. It is public. */
  summary: string;
  files: NewFile[];
}

/**
 * Commits one change. The message is public and says who confirmed it, unless `by` is null.
 * `prepare` checks it against everything stored at this moment, and is asked
 * again if another commit gets in first, so nothing is ever checked against old data.
 */
export async function save(
  env: Env,
  by: string | null,
  prepare: (library: Library) => Change | Promise<Change>,
): Promise<string> {
  const confirmed = by === null ? '' : `\n\nConfirmed by: ${by}`;
  for (let attempt = 0; attempt < config.saveAttempts; attempt += 1) {
    const head = await matchRepository(env);
    const { summary, files } = await prepare(await copiedLibrary(env));
    try {
      const commit = await addCommit(env, head, files, `${summary}${confirmed}`);
      await keepCommitted(env, commit, files);
      return commit;
    } catch (thrown) {
      if (!(thrown instanceof MovedOn)) throw thrown;
    }
  }
  throw new ApiError('conflict', 'Something else is being saved. Try again.');
}

export const asFile = (path: string, document: object): NewFile => ({
  path,
  content: `${JSON.stringify(document, null, 2)}\n`,
});
