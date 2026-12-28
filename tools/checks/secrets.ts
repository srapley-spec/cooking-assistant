/** Runs gitleaks, at a pinned version whose download is verified, over every commit. */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, toolConfig } from '../lib/config.ts';

interface GitleaksConfig {
  version: string;
  source: string;
  builds: Record<string, { file: string; sha256: string }>;
}

function install({ version, source, builds }: GitleaksConfig): string {
  const platform = `${process.platform}-${process.arch}`;
  const build = builds[platform];
  if (!build) throw new Error(`tools/config/gitleaks.json has no build for ${platform}`);

  const folder = join(ROOT, '.cache', `gitleaks-${version}`);
  const program = join(folder, 'gitleaks');
  if (existsSync(program)) return program;

  mkdirSync(folder, { recursive: true });
  const archive = join(folder, build.file);
  execFileSync('curl', ['-sSfL', '-o', archive, `${source}/v${version}/${build.file}`]);
  const found = createHash('sha256').update(readFileSync(archive)).digest('hex');
  if (found !== build.sha256) {
    rmSync(archive);
    throw new Error(`${build.file} does not match its checksum`);
  }
  execFileSync('tar', ['-xzf', archive, '-C', folder, 'gitleaks']);
  rmSync(archive);
  return program;
}

const program = install(toolConfig('gitleaks'));
const scan = (...args: string[]) =>
  execFileSync(program, [...args, '--redact', '--no-banner', '--log-level', 'warn'], {
    cwd: ROOT,
    stdio: 'inherit',
  });

try {
  scan('git', '.');
  scan('git', '.', '--pre-commit');
  scan('git', '.', '--staged');
} catch {
  process.exitCode = 1;
}
