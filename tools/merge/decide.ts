/** Whether the pipeline may merge a pull request. A pure function: github.ts supplies the facts. */
import { matchesAny } from '../lib/globs.ts';
import { valuesOf } from '../lib/trailers.ts';
import { reviewProblem, type Comment, type ReviewPaths } from './review.ts';

export interface PullRequest {
  number: number;
  title: string;
  headSha: string;
  headBranch: string;
  headRepository: string | null;
  base: string;
  body: string;
  /** Whether it already holds the newest commit of its base, so merging changes nothing in it. */
  holdsBase: boolean;
  draft: boolean;
  /** Null while GitHub is still working it out. */
  mergeable: boolean | null;
  /** Every path the change touches, including the old name of a renamed file. */
  paths: string[];
  /** How many files GitHub says changed, to notice a list it cut short. */
  changedFiles: number;
  listedFiles: number;
  comments: Comment[];
  checks: CheckRun[];
}

export interface CheckRun {
  id: number;
  name: string;
  status: string;
  conclusion: string | null;
}

export interface MergeRules {
  base: string;
  /** `merge` keeps the commits that branches stacked on this one share with it. */
  method: 'merge' | 'squash' | 'rebase';
  branchPrefixes: string[];
  neverMerges: string[];
  /** How often one check may be started on one commit of the base branch. */
  startsPerCommit: number;
  requiredChecks: { name: string; workflow: string; paths: string[] }[];
  afterMerge: { workflow: string; paths: string[] }[];
}

export interface Facts {
  repository: string;
  pullRequest: PullRequest;
  baseChecks: CheckRun[];
  rules: MergeRules;
  reviewPaths: ReviewPaths;
}

export const touches = (paths: string[], globs: string[]): boolean =>
  globs.includes('**') || paths.some((path) => matchesAny(path, globs));

/** Only the newest run of each name counts: a re-run replaces the one before. */
export function newestByName(runs: CheckRun[]): Map<string, CheckRun> {
  const oldestFirst = [...runs].sort((left, right) => left.id - right.id);
  return new Map(oldestFirst.map((run) => [run.name, run]));
}

export function checkProblem(
  name: string,
  run: CheckRun | undefined,
  where: string,
): string | null {
  if (!run) return `${name} has not run on ${where}`;
  if (run.status !== 'completed') return `${name} is still running on ${where}`;
  return run.conclusion === 'success' ? null : `${name} ended as ${run.conclusion} on ${where}`;
}

/**
 * The newest runs on the base branch that may have been dropped, and what starts each again.
 * Cancelled is also how a run that took too long ends, so the caller asks GitHub which it was.
 */
export function perhapsDropped(
  baseChecks: CheckRun[],
  rules: MergeRules,
): { id: number; workflow: string }[] {
  const newest = newestByName(baseChecks);
  return rules.requiredChecks.flatMap(({ name, workflow }) => {
    const run = newest.get(name);
    const starts = baseChecks.filter((check) => check.name === name).length;
    return run?.conclusion === 'cancelled' && starts < rules.startsPerCommit
      ? [{ id: run.id, workflow }]
      : [];
  });
}

/**
 * A failing main takes only its repair: a pull request that says `Mends main: <what>`, which makes
 * the checks run in full, and that was checked with main's newest commit in it. What lands is then
 * exactly what passed.
 */
function baseProblem(
  name: string,
  onBase: Map<string, CheckRun>,
  onHead: Map<string, CheckRun>,
  { body, holdsBase }: PullRequest,
  base: string,
): string | null {
  const problem = checkProblem(name, onBase.get(name), base);
  const failed = onBase.get(name)?.conclusion === 'failure';
  if (!failed || !holdsBase || valuesOf([body], 'Mends main').length === 0) return problem;
  return checkProblem(name, onHead.get(name), 'this commit');
}

/** Things about the pull request itself that mean the pipeline leaves it alone. */
function refusals({ repository, pullRequest, rules }: Facts): string[] {
  const { draft, headRepository, headBranch, base, paths } = pullRequest;
  const tests: [boolean, string][] = [
    [draft, 'it is a draft'],
    [headRepository !== repository, 'it comes from a fork'],
    [base !== rules.base, `it is not aimed at ${rules.base}`],
    [
      !rules.branchPrefixes.some((prefix) => headBranch.startsWith(prefix)),
      `its branch does not start with ${rules.branchPrefixes.join(' or ')}`,
    ],
    [
      touches(paths, rules.neverMerges),
      'it changes the rules of the pipeline, which only Sam merges',
    ],
    [
      pullRequest.listedFiles !== pullRequest.changedFiles,
      'GitHub did not list every file it changes',
    ],
  ];
  return tests.filter(([refused]) => refused).map(([, reason]) => reason);
}

function waits({ pullRequest, baseChecks, rules, reviewPaths }: Facts): string[] {
  const { paths, checks, headSha, comments, mergeable } = pullRequest;
  const onHead = newestByName(checks);
  const onBase = newestByName(baseChecks);
  const [main] = rules.requiredChecks;
  const reasons = [
    ...rules.requiredChecks
      .filter((check) => touches(paths, check.paths))
      .map(({ name }) => checkProblem(name, onHead.get(name), 'this commit')),
    // Never merge on top of a red or untested main, except to mend it (rule 4.3).
    ...rules.requiredChecks
      .filter((check) => check === main || onBase.has(check.name))
      .map(({ name }) => baseProblem(name, onBase, onHead, pullRequest, rules.base)),
    reviewProblem({ paths, comments, headSha }, reviewPaths),
    mergeable === null ? 'GitHub is still working out whether it merges cleanly' : null,
    mergeable === false ? `it conflicts with ${rules.base}` : null,
  ];
  return reasons.filter((reason) => reason !== null);
}

/** The reasons not to merge. None means merge. */
export function reasonsNotToMerge(facts: Facts): string[] {
  const refused = refusals(facts);
  return refused.length > 0 ? refused : waits(facts);
}
