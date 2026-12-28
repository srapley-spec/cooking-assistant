/** Fetches a program at a pinned version, checks its checksum, and keeps it in .cache/. */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, toolConfig } from './config.ts';

type Programs = Record<
  string,
  { source: string; builds: Record<string, { file: string; sha256: string }> }
>;

export function installProgram(name: string): string {
  const program = toolConfig<Programs>('programs')[name];
  const platform = `${process.platform}-${process.arch}`;
  const build = program?.builds[platform];
  if (!program || !build) {
    throw new Error(`tools/config/programs.json has no ${name} for ${platform}`);
  }

  const folder = join(ROOT, '.cache', build.sha256);
  const installed = join(folder, name);
  if (existsSync(installed)) return installed;

  mkdirSync(folder, { recursive: true });
  const archive = join(folder, build.file);
  execFileSync('curl', ['-sSfL', '--retry', '3', '-o', archive, `${program.source}/${build.file}`]);
  const found = createHash('sha256').update(readFileSync(archive)).digest('hex');
  if (found !== build.sha256) {
    rmSync(archive);
    throw new Error(`${build.file} does not match its checksum`);
  }
  execFileSync('tar', ['-xzf', archive, '-C', folder, name]);
  rmSync(archive);
  return installed;
}

/** Runs it over the repository. Its own output says what is wrong; a failure sets the exit code. */
export function runProgram(name: string, ...runs: string[][]): void {
  const installed = installProgram(name);
  for (const args of runs) {
    try {
      execFileSync(installed, args, { cwd: ROOT, stdio: 'inherit' });
    } catch {
      process.exitCode = 1;
    }
  }
}
