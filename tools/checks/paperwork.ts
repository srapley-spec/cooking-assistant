/** Rules 7.2, 16.3 and 17.5: the documents that travel with a change. */
import { matchesAny } from '../lib/globs.ts';
import type { Check, Repository } from '../lib/repository.ts';
import { isWaived, valuesOf } from '../lib/trailers.ts';

const CODE = ['packages/**', 'app/**', 'schemas/**', 'tools/**', '.github/workflows/**'];
const RELEASED = ['packages/**', 'app/**'];
const SCREENS = ['packages/site/src/screens/**'];
const TESTS = ['**/*.test.ts', '**/*.test.tsx'];
const DOCS = ['docs/**'];
const RELEASE_NOTES = ['docs/release-notes.md', 'docs/release-notes/*.md'];
/** Says how to write one, and is not one. */
const ABOUT_NOTES = ['docs/release-notes/README.md'];
const BOARDS = 'docs/prototype';

const changed = ({ changes }: Repository, globs: string[], except: string[] = []): boolean =>
  changes.some(({ path }) => matchesAny(path, globs) && !matchesAny(path, except));

export const docsCheck: Check = (repository) =>
  !changed(repository, CODE) || changed(repository, DOCS) || isWaived(repository.messages, 'Docs')
    ? []
    : [
        {
          message:
            'Code changed and nothing under docs/ did. Update it, or say "Docs: none — <reason>".',
        },
      ];

export const releaseNoteCheck: Check = (repository) =>
  !changed(repository, RELEASED, TESTS) ||
  changed(repository, RELEASE_NOTES, ABOUT_NOTES) ||
  isWaived(repository.messages, 'Release note')
    ? []
    : [
        {
          message:
            'This releases something. Add docs/release-notes/<what changed>.md, or say "Release note: none — <reason>".',
        },
      ];

export const boardCheck: Check = (repository) => {
  if (!changed(repository, SCREENS, TESTS) || isWaived(repository.messages, 'Board')) return [];
  const boards = valuesOf(repository.messages, 'Board');
  if (boards.length === 0) {
    return [{ message: `A screen changed. Name its prototype: "Board: <file in ${BOARDS}>".` }];
  }
  return boards
    .map((board) => `${BOARDS}/${board}`)
    .filter((path) => !repository.files.includes(path))
    .map((path) => ({ path, message: 'is named as the board but does not exist' }));
};
