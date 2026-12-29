/**
 * Starts a deploy when the data repository has been pushed to since the last one began.
 *
 * Asking from here, on a schedule, needs no token that reaches from one repository to the other.
 */
import { gitHubFromEnv, type WorkflowRun } from '../merge/github.ts';
import { toolConfig } from '../lib/config.ts';
import type { MergeRules } from '../merge/decide.ts';

const DEPLOY = 'deploy.yml';
/** These never fetched the data. */
const DID_NOTHING = ['skipped', 'cancelled'];

/**
 * One push gets one deploy, even if that deploy failed. Data that cannot be built would otherwise
 * be tried again at every look, and the site that is live stays up meanwhile.
 */
export function deployIsDue(pushedAt: string, deploys: WorkflowRun[]): boolean {
  const push = Date.parse(pushedAt);
  return !deploys.some(
    ({ conclusion, startedAt }) =>
      !DID_NOTHING.includes(conclusion ?? '') && Date.parse(startedAt) >= push,
  );
}

if (import.meta.main) {
  const { DATA_REPOSITORY: dataRepository = '' } = process.env;
  if (!dataRepository) throw new Error('DATA_REPOSITORY is not set');
  const { base } = toolConfig<MergeRules>('merge');
  const github = gitHubFromEnv();
  const pushedAt = await gitHubFromEnv({
    ...process.env,
    GITHUB_REPOSITORY: dataRepository,
  }).lastPush();
  if (deployIsDue(pushedAt, await github.newestRuns(DEPLOY))) {
    await github.startWorkflow(DEPLOY, base);
    console.log(`::notice::Data pushed at ${pushedAt} is not on the site yet: started a deploy`);
  } else {
    console.log(`Nothing new since the push at ${pushedAt}`);
  }
}
