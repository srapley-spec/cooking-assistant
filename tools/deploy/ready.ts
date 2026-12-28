/** Whether this commit of main may be deployed. Run by the deploy workflow before anything else. */
import { appendFileSync } from 'node:fs';
import { toolConfig } from '../lib/config.ts';
import { checkProblem, newestByName, type CheckRun, type MergeRules } from '../merge/decide.ts';
import { gitHubFromEnv } from '../merge/github.ts';

interface Readiness {
  /** Not yet: the checks start the deploy again when they pass. */
  wait: string | null;
  /** Never, until someone changes something. */
  refuse: string | null;
}

export function readiness(checks: CheckRun[], required: string, notInUse: string[]): Readiness {
  return {
    wait: checkProblem(required, newestByName(checks).get(required), 'this commit'),
    refuse:
      notInUse.length > 0
        ? 'tools/config/compatibility.json still lists contracts as not in use. Empty it first.'
        : null,
  };
}

/** The line the workflow reads: nothing after this step runs unless it is `ready=true`. */
export function outputLine({ wait, refuse }: Readiness): string {
  return `ready=${String(wait === null && refuse === null)}\n`;
}

if (import.meta.main) {
  const { GITHUB_SHA: commit = '', GITHUB_OUTPUT: output = '' } = process.env;
  const [main] = toolConfig<MergeRules>('merge').requiredChecks;
  if (!main) throw new Error('tools/config/merge.json requires no check');
  const { notInUse } = toolConfig<{ notInUse: string[] }>('compatibility');
  const result = readiness(await gitHubFromEnv().checks(commit), main.name, notInUse);
  const { wait, refuse } = result;
  if (wait) console.log(`::notice::Not deploying: ${wait}`);
  if (refuse) console.log(`::error::Not deploying: ${refuse}`);
  process.exitCode = refuse ? 1 : 0;
  appendFileSync(output, outputLine(result));
}
