/**
 * Runs the whole app on this computer with invented recipes: the real site and the real Worker,
 * and no account, secret or real data. Stop it with Ctrl+C.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import site from '../../packages/site/site.config.json' with { type: 'json' };
import { ROOT, toolConfig } from '../lib/config.ts';
import { librarySql, type LibraryFile } from './library-sql.ts';

const { householdCode, port } = toolConfig<{ householdCode: string; port: number }>('try');
const WORKER = join(ROOT, 'packages/worker');
/** Kept between runs, so a meal planned yesterday is still there. Delete it to start again. */
const STATE = join(WORKER, '.wrangler/try');
const data = process.env['DATA_DIR'] ?? join(ROOT, 'packages/site', site.exampleData);

const filesIn = (folder: string): LibraryFile[] =>
  existsSync(join(data, folder))
    ? readdirSync(join(data, folder))
        .filter((file) => file.endsWith('.json'))
        .map((file) => ({
          path: `${folder}/${file}`,
          content: readFileSync(join(data, folder, file), 'utf8'),
        }))
    : [];

function wrangler(...args: string[]): void {
  execFileSync('npx', ['wrangler', ...args, '--persist-to', STATE], {
    cwd: WORKER,
    stdio: ['ignore', 'ignore', 'inherit'],
    env: { ...process.env, CI: 'true', WRANGLER_HIDE_BANNER: 'true' },
  });
}

console.log('Building the app…');
execFileSync('npm', ['run', 'build'], { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] });

console.log('Setting up its database…');
wrangler('d1', 'migrations', 'apply', 'DB', '--local');
const seed = join(STATE, 'library.sql');
writeFileSync(seed, librarySql(['recipes', 'menus', 'config'].flatMap(filesIn)));
wrangler('d1', 'execute', 'DB', '--local', '--yes', '--file', seed);

console.log(`
Open      http://localhost:${port}
Sign in   ${householdCode}
Stop      Ctrl+C
`);
spawnSync(
  'npx',
  [
    'wrangler',
    'dev',
    ...['--port', String(port), '--persist-to', STATE],
    ...['--var', `HOUSEHOLD_CODE:${householdCode}`],
    ...['--var', `PUBLIC_ORIGIN:http://localhost:${port}`, '--log-level', 'warn'],
  ],
  { cwd: WORKER, stdio: 'inherit' },
);
