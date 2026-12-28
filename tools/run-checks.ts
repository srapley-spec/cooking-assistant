/** `npm run check`, `check:changed` and `check:one`. See tools/README.md. */
import { spawn } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { CHECKS } from './checks/index.ts';
import { ROOT, toolConfig } from './lib/config.ts';
import { openRepository } from './lib/git-repository.ts';
import { formatProblem, type Repository } from './lib/repository.ts';
import { selectChecks, type Gate } from './lib/select.ts';

interface Result {
  name: string;
  passed: boolean;
  output: string;
  seconds: number;
}

const BUILD = 'npm run build';

function runCommand(command: string): Promise<Omit<Result, 'name' | 'seconds'>> {
  return new Promise((resolve) => {
    const child = spawn(command, { cwd: ROOT, shell: true, stdio: ['ignore', 'pipe', 'pipe'] });
    const chunks: Buffer[] = [];
    child.stdout.on('data', (chunk: Buffer) => chunks.push(chunk));
    child.stderr.on('data', (chunk: Buffer) => chunks.push(chunk));
    child.on('close', (code) =>
      resolve({ passed: code === 0, output: Buffer.concat(chunks).toString() }),
    );
  });
}

async function runWritten(name: string, repository: Repository) {
  const check = CHECKS[name];
  if (!check) throw new Error(`No check is called ${name}`);
  const problems = await check(repository);
  return { passed: problems.length === 0, output: problems.map(formatProblem).join('\n') };
}

async function timed(name: string, run: () => Promise<Omit<Result, 'name' | 'seconds'>>) {
  const started = performance.now();
  const outcome = await run().catch((error: unknown) => ({
    passed: false,
    output: error instanceof Error ? (error.stack ?? error.message) : String(error),
  }));
  const result = { name, ...outcome, seconds: (performance.now() - started) / 1000 };
  console.log(`${result.passed ? 'pass' : 'FAIL'}  ${name}  ${result.seconds.toFixed(1)}s`);
  if (!result.passed) console.log(result.output.trimEnd());
  return result;
}

function namesToRun(args: string[], gate: Gate, repository: Repository): string[] {
  if (args.includes('--all')) return Object.keys(gate.checks);
  if (args.includes('--changed')) {
    const paths = repository.changes.map(({ path }) => path);
    return selectChecks(gate, paths);
  }
  const unknown = args.filter((name) => !(name in gate.checks));
  if (args.length === 0 || unknown.length > 0) {
    const known = Object.keys(gate.checks).join(', ');
    throw new Error(
      `Name one or more of: ${known}. Not known: ${unknown.join(', ') || 'none given'}`,
    );
  }
  return args;
}

/** Shown on the run's page in GitHub Actions. */
function summarise(results: Result[]): void {
  const file = process.env['GITHUB_STEP_SUMMARY'];
  if (!file) return;
  const rows = results.map(
    ({ name, passed, seconds }) =>
      `| ${name} | ${passed ? 'pass' : '**fail**'} | ${seconds.toFixed(1)}s |`,
  );
  appendFileSync(file, ['| Check | Result | Time |', '|---|---|---|', ...rows, ''].join('\n'));
}

const gate: Gate = toolConfig('checks');
const repository = openRepository(ROOT);
const names = namesToRun(process.argv.slice(2), gate, repository);
const results: Result[] = [];

if (names.some((name) => gate.checks[name]?.needsBuild)) {
  results.push(await timed('build', () => runCommand(BUILD)));
}
if (results.every(({ passed }) => passed)) {
  const run = (name: string) => {
    const command = gate.checks[name]?.command;
    return timed(name, () =>
      command ? runCommand(`npx ${command}`) : runWritten(name, repository),
    );
  };
  results.push(...(await Promise.all(names.map(run))));
}
summarise(results);
const failed = results.filter(({ passed }) => !passed).map(({ name }) => name);
console.log(failed.length ? `Failed: ${failed.join(', ')}` : `All ${results.length} passed`);
process.exitCode = failed.length ? 1 : 0;
