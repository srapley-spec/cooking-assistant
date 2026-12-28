import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Change, ChangeKind, Repository } from './repository.ts';

const DEFAULT_BASE = 'origin/main';
const MAX_OUTPUT = 256 * 1024 * 1024;
const KINDS: Record<string, ChangeKind> = { A: 'added', D: 'deleted' };

function gitIn(root: string) {
  return (...args: string[]): string =>
    execFileSync('git', args, {
      cwd: root,
      encoding: 'utf8',
      maxBuffer: MAX_OUTPUT,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
}

const splitNul = (output: string): string[] => output.split('\0').filter(Boolean);

/** `git diff --name-status -z` alternates a status letter and a path. */
export function parseNameStatus(output: string): Change[] {
  const fields = splitNul(output);
  const changes: Change[] = [];
  for (let index = 0; index + 1 < fields.length; index += 2) {
    const [status = '', path = ''] = fields.slice(index, index + 2);
    changes.push({ path, kind: KINDS[status] ?? 'modified' });
  }
  return changes;
}

export function openRepository(root: string, env: NodeJS.ProcessEnv = process.env): Repository {
  const git = gitIn(root);
  const base = git('merge-base', env['BASE_REF'] ?? DEFAULT_BASE, 'HEAD').trim();
  const untracked = splitNul(git('ls-files', '-z', '--others', '--exclude-standard'));
  const tracked = splitNul(git('ls-files', '-z'));
  const baseFiles = new Set(splitNul(git('ls-tree', '-r', '-z', '--name-only', base)));
  const commits = git('log', '--format=%B%x00', `${base}..HEAD`).split('\0');

  return {
    files: [...tracked, ...untracked].filter((path) => existsSync(join(root, path))).sort(),
    read: (path) => readFileSync(join(root, path), 'utf8'),
    readBytes: (path) => readFileSync(join(root, path)),
    changes: [
      ...parseNameStatus(git('diff', '--name-status', '--no-renames', '-z', base)),
      ...untracked.map((path): Change => ({ path, kind: 'added' })),
    ],
    readBase: (path) => (baseFiles.has(path) ? git('show', `${base}:${path}`) : null),
    messages: [...commits, env['PR_BODY'] ?? ''].map((text) => text.trim()).filter(Boolean),
  };
}
