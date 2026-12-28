/** Links between documents lead somewhere. Addresses on the web are not fetched. */
import { posix } from 'node:path';
import { matchesAny } from '../lib/globs.ts';
import type { Check, Problem } from '../lib/repository.ts';

const LINK = /\]\(([^)\s]+)\)/g;
const ELSEWHERE = /^(?:[a-z][a-z0-9+.-]*:|#)/i;

export const linksCheck: Check = (repository) => {
  const leadsSomewhere = (path: string) =>
    repository.files.some((file) => file === path || file.startsWith(`${path}/`));

  return repository.files
    .filter((path) => matchesAny(path, ['**/*.md']))
    .flatMap((path): Problem[] =>
      [...repository.read(path).matchAll(LINK)]
        .map(([, target = '']) => target)
        .filter((target) => !ELSEWHERE.test(target))
        .map((target) => target.replace(/#.*$/, '').replace(/\/$/, ''))
        .filter((target) => !leadsSomewhere(posix.join(posix.dirname(path), target)))
        .map((target) => ({ path, message: `links to ${target}, which does not exist` })),
    );
};
