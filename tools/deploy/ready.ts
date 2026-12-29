/**
 * Which commit of main to deploy. Run by the deploy workflow before anything else.
 *
 * The next merge can land between the checks passing and this running. So this looks for the newest
 * commit that has passed, not only at the newest commit: otherwise a busy queue stops every deploy.
 */
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { toolConfig } from '../lib/config.ts';
import type { CheckRun, MergeRules } from '../merge/decide.ts';
import { gitHubFromEnv } from '../merge/github.ts';

/** How many commits of main to look back through. Only a few can ever be waiting for a check. */
const LOOK_BACK = 20;
const COMPATIBILITY = 'tools/config/compatibility.json';

interface Choice {
  /** Null when nothing may be deployed. */
  commit: string | null;
  /** The newer commits, none of which has passed yet. */
  passedOver: string[];
}

/**
 * `commits` are main's own, newest first. A pull request's commits may have passed without the rest
 * of main. One pass is enough, whatever a later run of the same check says: the commit may already
 * be live, and passing it over would put an older one back.
 */
export async function newestPassed(
  commits: string[],
  required: string,
  checksOf: (commit: string) => Promise<CheckRun[]>,
): Promise<Choice> {
  const passedOver: string[] = [];
  for (const commit of commits) {
    const runs = await checksOf(commit);
    const passed = ({ name, conclusion }: CheckRun) =>
      name === required && conclusion === 'success';
    if (runs.some(passed)) return { commit, passedOver };
    passedOver.push(commit);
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
  const { GITHUB_OUTPUT: output = '' } = process.env;
  const { base, requiredChecks } = toolConfig<MergeRules>('merge');
  const [main] = requiredChecks;
  if (!main) throw new Error('tools/config/merge.json requires no check');
  const github = gitHubFromEnv();
  // Main as it is now, not the commit this run began with: an old run may have been started again.
  const commits = commitsOfMain(`origin/${base}`, LOOK_BACK);
  const choice = await newestPassed(commits, main.name, (commit) => github.checks(commit, 'all'));
  for (const commit of choice.passedOver) {
    console.log(`::notice::${main.name} has not passed on ${commit}, so it is passed over`);
  }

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
