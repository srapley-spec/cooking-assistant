/**
 * Reads every recipe in a folder of data and says what would leave a cook to guess:
 * `node tools/simulate/written.ts <data folder>`. It reads whatever folder it is given, so it is
 * run by hand on the real recipes and never by a test.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { followProblems, type Kitchen, type Recipe } from '@cooking-assistant/core';
import { ROOT } from '../lib/config.ts';

const read = <T>(path: string): T => JSON.parse(readFileSync(path, 'utf8')) as T;

const [folder] = process.argv.slice(2);
if (!folder) throw new Error('Give the folder that holds recipes/.');
const kitchen = read<Kitchen>(join(ROOT, 'packages/worker/config/home-kitchen.json'));
const recipes = join(folder, 'recipes');

let broken = 0;
for (const file of readdirSync(recipes).filter((name) => name.endsWith('.json'))) {
  const problems = followProblems(read<Recipe>(join(recipes, file)), kitchen);
  broken += problems.length;
  console.log(`${problems.length === 0 ? 'PASS' : 'FAIL'} ${file}`);
  for (const { rule, path, message } of problems) console.log(`  ${rule}  ${path}: ${message}`);
}
console.log(`\n${broken} things a cook would have to guess.`);
process.exitCode = broken > 0 ? 1 : 0;
