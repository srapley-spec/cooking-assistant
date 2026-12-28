/** Spec section 2, rule 9: small files, and no recipe or equipment names in code. */
import { toolConfig } from '../lib/config.ts';
import { matchesAny } from '../lib/globs.ts';
import type { Check, Problem, Repository } from '../lib/repository.ts';

interface Limits {
  maxLines: number;
  source: string[];
  /** Written by a tool, so neither rule applies. */
  generated: string[];
  namesForbiddenIn: string[];
  namesAllowedIn: string[];
  namesComeFrom: string[];
}

interface NamedData {
  id?: string;
  name?: string;
  equipment?: string[];
}

const escaped = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function namesInData(repository: Repository, limits: Limits): string[] {
  const names = repository.files
    .filter((path) => matchesAny(path, limits.namesComeFrom))
    .map((path) => JSON.parse(repository.read(path)) as NamedData)
    .flatMap(({ id, name, equipment = [] }) => [id, name, ...equipment]);
  return [...new Set(names.filter((name) => name !== undefined))];
}

function longFiles(repository: Repository, limits: Limits): Problem[] {
  return repository.files
    .filter((path) => matchesAny(path, limits.source))
    .map((path) => ({ path, lines: repository.read(path).trimEnd().split('\n').length }))
    .filter(({ lines }) => lines > limits.maxLines)
    .map(({ path, lines }) => ({
      path,
      message: `${lines} lines; the limit is ${limits.maxLines}. Split it by job.`,
    }));
}

function namesInCode(repository: Repository, limits: Limits): Problem[] {
  const names = namesInData(repository, limits);
  if (names.length === 0) return [];
  const pattern = new RegExp(`(?<![\\w-])(${names.map(escaped).join('|')})(?![\\w-])`, 'i');
  return repository.files
    .filter((path) => matchesAny(path, limits.namesForbiddenIn))
    .filter((path) => !matchesAny(path, limits.namesAllowedIn))
    .flatMap((path) =>
      repository
        .read(path)
        .split('\n')
        .flatMap((text, index): Problem[] => {
          const name = text.match(pattern)?.[1];
          const message = `names "${name}", which is data. Read it from the data instead.`;
          return name ? [{ path, line: index + 1, message }] : [];
        }),
    );
}

export function structureCheck(limits: Limits = toolConfig('limits')): Check {
  return (repository) => {
    const written = {
      ...repository,
      files: repository.files.filter((path) => !matchesAny(path, limits.generated)),
    };
    return [...longFiles(written, limits), ...namesInCode(written, limits)];
  };
}
