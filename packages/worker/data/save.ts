/** The one way anything reaches the data repository. */
import { addCommit, MovedOn, type NewFile } from '../adapters/github.ts';
import { ApiError } from '../api/api-error.ts';
import config from '../config/data-repository.json';
import type { Env } from '../env.ts';
import { keepCommitted, matchRepository } from './copy.ts';
import { copiedLibrary, type Library } from './library.ts';
import { markThoseWithout } from '../store/cooked.ts';
import { keptApart } from './untested.ts';

export interface Change {
  /** What changed, for the commit message. It is public. */
  summary: string;
  files: NewFile[];
}

/**
 * Commits one change. The message is public, so it never says who made the change.
 * `prepare` checks it against everything stored at this moment, and is asked
 * again if another commit gets in first, so nothing is ever checked against old data.
 */
export async function save(
  env: Env,
  prepare: (library: Library) => Change | Promise<Change>,
): Promise<string> {
  for (let attempt = 0; attempt < config.saveAttempts; attempt += 1) {
    const head = await matchRepository(env);
    const books = await copiedLibrary(env);
    const { summary, files: prepared } = await prepare(books);
    const { files, marks } = await keptApart(env, prepared, books.recipes);
    try {
      const commit = await addCommit(env, head, files, summary);
      await keepCommitted(env, commit, files);
      await markThoseWithout(env, marks);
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
