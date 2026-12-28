/** Looks at every open pull request and merges the first that is ready. Run by the workflow. */
import { toolConfig, readJson } from '../lib/config.ts';
import { reasonsNotToMerge, touches, type MergeRules, type PullRequest } from './decide.ts';
import { GitHub } from './github.ts';
import type { ReviewPaths } from './review.ts';

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

/** Merging with the built-in token starts nothing by itself, so what main needs is started here. */
async function merge(github: GitHub, pullRequest: PullRequest, rules: MergeRules): Promise<void> {
  await github.merge(pullRequest);
  await github.report(pullRequest.headSha, true, 'Merged');
  const needed = rules.afterMerge.filter(({ paths }) => touches(pullRequest.paths, paths));
  await Promise.all(needed.map(({ workflow }) => github.startWorkflow(workflow, rules.base)));
}

/** At most one merge a run: main is tested before the next lands on it. */
export async function mergeFirstReady(
  github: GitHub,
  rules: MergeRules,
  reviewPaths: ReviewPaths,
): Promise<string[]> {
  const log: string[] = [];
  const baseChecks = await github.checks(rules.base);
  for (const number of await github.openPullRequests(rules.base)) {
    const pullRequest = await github.pullRequest(number);
    const { repository } = github;
    const reasons = reasonsNotToMerge({ repository, pullRequest, baseChecks, rules, reviewPaths });
    if (reasons.length === 0) {
      await merge(github, pullRequest, rules);
      return [...log, `#${number}: merged`];
    }
    await github.report(pullRequest.headSha, false, `Waiting: ${reasons.join('; ')}`);
    log.push(`#${number}: ${reasons.join('; ')}`);
  }
  return log;
}

if (import.meta.main) {
  const github = new GitHub({
    repository: required('GITHUB_REPOSITORY'),
    token: required('GITHUB_TOKEN'),
    api: required('GITHUB_API_URL'),
  });
  const reviewPaths = readJson<ReviewPaths>('docs/review-paths.json');
  const log = await mergeFirstReady(github, toolConfig('merge'), reviewPaths);
  console.log(log.join('\n') || 'No open pull requests');
}
