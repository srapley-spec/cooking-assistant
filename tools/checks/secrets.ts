/** Looks for secrets in every commit, and in what is not committed yet. */
import { runProgram } from '../lib/program.ts';

const QUIET = ['--redact', '--no-banner', '--log-level', 'warn'];

runProgram(
  'gitleaks',
  ['git', '.', ...QUIET],
  ['git', '.', '--pre-commit', ...QUIET],
  ['git', '.', '--staged', ...QUIET],
);
