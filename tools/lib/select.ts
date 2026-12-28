import { matchesAny } from './globs.ts';

export interface CheckDefinition {
  /** A program to run. Without one, the check is the function of the same name in checks/. */
  command?: string;
  needsBuild?: boolean;
}

export interface Gate {
  checks: Record<string, CheckDefinition>;
  always: string[];
  rules: { paths: string[]; checks: string[] }[];
}

/** The checks a change needs, in the gate's order. A path no rule covers needs every check. */
export function selectChecks(gate: Gate, paths: readonly string[]): string[] {
  const all = Object.keys(gate.checks);
  const needed = new Set(gate.always);
  for (const path of paths) {
    const rules = gate.rules.filter((rule) => matchesAny(path, rule.paths));
    if (rules.length === 0) return all;
    for (const name of rules.flatMap((rule) => rule.checks)) needed.add(name);
  }
  return all.filter((name) => needed.has(name));
}
