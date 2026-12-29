/** Looks at every open pull request and merges the first that is ready. Run by the workflow. */
import { readJson, toolConfig } from '../lib/config.ts';
import {
  perhapsDropped,
  reasonsNotToMerge,
  touches,
  type CheckRun,
  type MergeRules,
  type PullRequest,
} from './decide.ts';
import { gitHubFromEnv, type GitHub } from './github.ts';
import type { ReviewPaths } from './review.ts';

export interface Outcome {
  log: string[];
  /** What went wrong. One failure does not stop the pull requests after it being looked at. */
  failures: string[];
}

const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

async function failuresOf(...tasks: Promise<unknown>[]): Promise<string[]> {
  const settled = await Promise.allSettled(tasks);
  return settled
    .filter((result) => result.status === 'rejected')
    .map(({ reason }) => messageOf(reason));
}

/**
 * Merging with the built-in token starts nothing by itself, so what main needs is started here.
 * That comes before the status, which is only for people to read.
 */
async function afterMerge(github: GitHub, merged: PullRequest, rules: MergeRules) {
  const needed = rules.afterMerge.filter(({ paths }) => touches(merged.paths, paths));
  const starts = needed.map(({ workflow }) => github.startWorkflow(workflow, rules.base));
  const failures = await failuresOf(...starts);
  return [...failures, ...(await failuresOf(github.report(merged.headSha, true, 'Merged')))];
}

/** Nothing else starts a check again on main when GitHub found no machine for it. */
async function restartDropped(
  github: GitHub,
  baseChecks: CheckRun[],
  rules: MergeRules,
  log: string[],
): Promise<string[]> {
  const restarts = perhapsDropped(baseChecks, rules).map(async ({ id, workflow }) => {
    if (await github.hadMachine(id)) return;
    await github.startWorkflow(workflow, rules.base);
    log.push(`${rules.base}: started ${workflow} again`);
  });
  return failuresOf(...restarts);
}

/** At most one merge a run: main is tested before the next lands on it. */
export async function mergeFirstReady(
  github: GitHub,
  rules: MergeRules,
  reviewPaths: ReviewPaths,
): Promise<Outcome> {
  const outcome: Outcome = { log: [], failures: [] };
  const fail = (number: number, messages: string[]) =>
    outcome.failures.push(...messages.map((message) => `#${number}: ${message}`));
  const { repository } = github;
  const baseChecks = await github.checks(rules.base);
  outcome.failures.push(...(await restartDropped(github, baseChecks, rules, outcome.log)));

  for (const number of await github.openPullRequests(rules.base)) {
    try {
      const pullRequest = await github.pullRequest(number);
      const facts = { repository, pullRequest, baseChecks, rules, reviewPaths };
      const reasons = reasonsNotToMerge(facts);
      if (reasons.length === 0) {
        await github.merge(pullRequest, rules.method);
        outcome.log.push(`#${number}: merged`);
        fail(number, await afterMerge(github, pullRequest, rules));
        return outcome;
      }
      outcome.log.push(`#${number}: ${reasons.join('; ')}`);
      await github.report(pullRequest.headSha, false, `Waiting: ${reasons.join('; ')}`);
    } catch (error) {
      fail(number, [messageOf(error)]);
    }
  }
  return outcome;
}

if (import.meta.main) {
  const reviewPaths = readJson<ReviewPaths>('docs/review-paths.json');
  const outcome = await mergeFirstReady(gitHubFromEnv(), toolConfig('merge'), reviewPaths);
  console.log(outcome.log.join('\n') || 'No open pull requests');
  for (const failure of outcome.failures) console.log(`::error::${failure}`);
  process.exitCode = outcome.failures.length > 0 ? 1 : 0;
}
