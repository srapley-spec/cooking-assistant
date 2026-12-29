/**
 * Which commit of main to deploy. Run by the deploy workflow before anything else.
 *
 * The next merge can land between the checks passing and this running. So this looks for the newest
 * commit that has passed, not only at the newest commit: otherwise a busy queue stops every deploy.
 */
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { toolConfig } from '../lib/config.ts';
import { checkProblem, newestByName, type CheckRun, type MergeRules } from '../merge/decide.ts';
import { gitHubFromEnv } from '../merge/github.ts';

/** How many commits of main to look back through. Only a few can ever be waiting for a check. */
const LOOK_BACK = 20;
const COMPATIBILITY = 'tools/config/compatibility.json';

interface Choice {
  /** Null when nothing may be deployed. */
  commit: string | null;
  /** Why each newer commit was passed over. */
  passedOver: string[];
}

/** `commits` are main's own, newest first. A pull request's commits may have passed without the rest of main. */
export async function newestPassed(
  commits: string[],
  required: string,
  checksOf: (commit: string) => Promise<CheckRun[]>,
): Promise<Choice> {
  const passedOver: string[] = [];
  for (const commit of commits) {
    const run = newestByName(await checksOf(commit)).get(required);
    const problem = checkProblem(required, run, commit);
    if (problem === null) return { commit, passedOver };
    passedOver.push(problem);
  }
  return { commit: null, passedOver };
}

/** Main itself at each merge, without the commits the pull requests brought. */
export function commitsOfMain(from: string, count: number, folder = process.cwd()): string[] {
  const args = ['rev-list', '--first-parent', `--max-count=${count}`, from];
  return execFileSync('git', args, { cwd: folder, encoding: 'utf8' }).trim().split('\n');
}

export function refusal(notInUse: string[]): string | null {
  return notInUse.length > 0
    ? `${COMPATIBILITY} still lists contracts as not in use. Empty it first.`
    : null;
}

/** The line the workflow reads: nothing after this step runs unless it names a commit. */
export const outputLine = (commit: string | null): string => `commit=${commit ?? ''}\n`;

if (import.meta.main) {
  const { GITHUB_SHA: newest = '', GITHUB_OUTPUT: output = '' } = process.env;
  const [main] = toolConfig<MergeRules>('merge').requiredChecks;
  if (!main) throw new Error('tools/config/merge.json requires no check');
  const github = gitHubFromEnv();
  const choice = await newestPassed(commitsOfMain(newest, LOOK_BACK), main.name, (commit) =>
    github.checks(commit),
  );
  for (const reason of choice.passedOver) console.log(`::notice::Passed over: ${reason}`);

  let refuse: string | null = null;
  if (choice.commit) {
    // As that commit has it, because that commit is what would be deployed.
    const file = execFileSync('git', ['show', `${choice.commit}:${COMPATIBILITY}`], {
      encoding: 'utf8',
    });
    refuse = refusal((JSON.parse(file) as { notInUse: string[] }).notInUse);
  }
  if (refuse) console.log(`::error::Not deploying: ${refuse}`);
  else if (choice.commit) console.log(`::notice::Deploying ${choice.commit}`);
  else console.log(`::notice::Not deploying: none of the last ${LOOK_BACK} commits has passed`);
  process.exitCode = refuse ? 1 : 0;
  appendFileSync(output, outputLine(refuse ? null : choice.commit));
}
