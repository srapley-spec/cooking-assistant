import { expect, test } from 'vitest';
import { readJson } from '../lib/config.ts';
import { needsReview, reviewProblem, type Comment, type ReviewPaths } from './review.ts';

const HEAD = 'a'.repeat(40);
const OLD = 'b'.repeat(40);
const rules: ReviewPaths = { exempt: ['docs/**'], neverExempt: ['docs/rules.json'] };
const says = (body: string, canWrite = true): Comment => ({ body, canWrite });
const problem = (comments: Comment[], paths = ['src/a.ts']) =>
  reviewProblem({ paths, comments, headSha: HEAD }, rules);

test.each([
  ['PASS for this commit', [says(`9.1 PASS ${HEAD}`)]],
  ['PASS with the commit as code, then findings', [says(`9.1 PASS \`${HEAD}\`\n\nFindings.`)]],
  ['PASS after changes were made', [says('9.1 CHANGES NEEDED'), says(`9.1 PASS ${HEAD}`)]],
])('allows %s', (_, comments) => {
  expect(problem(comments)).toBeNull();
});

test.each([
  ['nothing', []],
  ['PASS for another commit', [says(`9.1 PASS ${OLD}`)]],
  ['PASS with a short commit', [says('9.1 PASS aaaaaaa')]],
  ['PASS with no commit', [says('9.1 PASS')]],
  ['PASS from someone who cannot write', [says(`9.1 PASS ${HEAD}`, false)]],
  ['a quoted PASS', [says(`> 9.1 PASS ${HEAD}`)]],
  ['PASS mentioned in a sentence', [says(`I will post 9.1 PASS ${HEAD} later`)]],
  ['changes asked for after a PASS', [says(`9.1 PASS ${HEAD}`), says('9.1 CHANGES NEEDED')]],
])('is held by %s', (_, comments) => {
  expect(problem(comments)).not.toBeNull();
});

test('documents need no review unless they are on the never-exempt list', () => {
  expect(problem([], ['docs/a.md'])).toBeNull();
  expect(problem([], ['docs/a.md', 'docs/rules.json'])).not.toBeNull();
});

const real = readJson<ReviewPaths>('docs/review-paths.json');

test.each([
  'packages/core/src/index.ts',
  'packages/worker/wrangler.jsonc',
  'app/check.sh',
  'schemas/recipe.schema.json',
  'tests/browser/home.spec.ts',
  'tools/merge/decide.ts',
  'tools/config/merge.json',
  'docs/review-paths.json',
  '.github/workflows/checks.yml',
  'package-lock.json',
  '.npmrc',
  'some-new-folder/anything',
])('in this repository %s needs a review', (path) => {
  expect(needsReview(path, real)).toBe(true);
});
