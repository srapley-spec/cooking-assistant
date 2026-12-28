/** Rule 9.5: an independent review is recorded as a comment naming the exact commit reviewed. */
import { matchesAny } from '../lib/globs.ts';

export interface ReviewPaths {
  exempt: string[];
  neverExempt: string[];
}

export interface Comment {
  body: string;
  /** Whether its author may push to this repository. */
  canWrite: boolean;
}

interface Reviewed {
  paths: string[];
  /** Oldest first. */
  comments: Comment[];
  headSha: string;
}

const VERDICT = /^9\.1 (PASS|CHANGES NEEDED)\b[ \t]*`?([0-9a-f]{40})?\b/gm;

export function needsReview(path: string, { exempt, neverExempt }: ReviewPaths): boolean {
  return matchesAny(path, neverExempt) || !matchesAny(path, exempt);
}

/** The latest verdict decides, so a later CHANGES NEEDED holds what an earlier PASS allowed. */
export function reviewProblem(
  { paths, comments, headSha }: Reviewed,
  reviewPaths: ReviewPaths,
): string | null {
  if (!paths.some((path) => needsReview(path, reviewPaths))) return null;
  const verdicts = comments
    .filter(({ canWrite }) => canWrite)
    .flatMap(({ body }) => [...body.matchAll(VERDICT)]);
  const [, verdict, commit] = verdicts.at(-1) ?? [];
  if (verdict === undefined) return `it needs an independent review: "9.1 PASS ${headSha}"`;
  if (verdict !== 'PASS') return 'the reviewer asked for changes';
  return commit === headSha ? null : 'the review passed a different commit';
}
