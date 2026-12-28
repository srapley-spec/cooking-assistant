/** Rule 11.6: within a version, a published schema or contract fixture only gains things. */
import { toolConfig } from '../lib/config.ts';
import { matchesAny } from '../lib/globs.ts';
import type { Check, Problem, Repository } from '../lib/repository.ts';
import { approvedRemovals } from '../lib/trailers.ts';

interface CompatibilityRules {
  notInUse: string[];
}

type Json = null | boolean | number | string | Json[] | JsonObject;
interface JsonObject {
  [key: string]: Json;
}

const SCHEMAS = ['schemas/**/*.json'];
const FIXTURES = ['tests/contracts/**'];
const REMOVAL = 'Removes contract';

/** Words for people, which may change freely. */
const PROSE = new Set(['title', 'description', '$comment', 'examples']);
/** Maps from a name to a schema: a new name is an addition. */
const NAMED_SCHEMAS = new Set(['properties', '$defs']);

const isObject = (value: Json | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const same = (left: Json | undefined, right: Json | undefined): boolean =>
  JSON.stringify(left) === JSON.stringify(right);

const missingFrom = (values: Json, others: Json): Json[] =>
  Array.isArray(values) && Array.isArray(others)
    ? values.filter((value) => !others.some((other) => same(value, other)))
    : [];

function namedSchemaChanges(before: JsonObject, after: JsonObject, at: string): string[] {
  return Object.entries(before).flatMap(([name, schema]) =>
    name in after
      ? schemaChanges(schema, after[name] ?? null, `${at}/${name}`)
      : [`${at}/${name} was removed`],
  );
}

function keywordChanges(key: string, before: Json, after: Json, at: string): string[] {
  if (key === 'required') {
    return missingFrom(after, before).map((name) => `${at} now requires ${JSON.stringify(name)}`);
  }
  if (key === 'enum') {
    return missingFrom(before, after).map(
      (value) => `${at} no longer allows ${JSON.stringify(value)}`,
    );
  }
  if (NAMED_SCHEMAS.has(key) && isObject(before) && isObject(after)) {
    return namedSchemaChanges(before, after, `${at}/${key}`);
  }
  return schemaChanges(before, after, `${at}/${key}`);
}

/** Everything in `after` that could refuse, or change the meaning of, what `before` accepted. */
export function schemaChanges(before: Json, after: Json, at = ''): string[] {
  if (!isObject(before) || !isObject(after)) {
    return same(before, after) ? [] : [`${at} changed`];
  }
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  return [...keys]
    .filter((key) => !PROSE.has(key))
    .flatMap((key) => {
      const [old, now] = [before[key], after[key]];
      if (old !== undefined && now !== undefined) return keywordChanges(key, old, now, at);
      if (old === undefined && key === '$defs') return [];
      return [`${at}/${key} was ${old === undefined ? 'added' : 'removed'}`];
    });
}

function changesTo(repository: Repository, path: string): string[] {
  const before = repository.readBase(path);
  if (before === null) return [];
  if (!repository.files.includes(path)) return ['was removed'];
  if (!matchesAny(path, SCHEMAS)) return ['was changed: publish a new version beside it instead'];
  return schemaChanges(JSON.parse(before) as Json, JSON.parse(repository.read(path)) as Json);
}

export function compatibilityCheck(
  { notInUse }: CompatibilityRules = toolConfig('compatibility'),
): Check {
  return (repository) => {
    const approved = approvedRemovals(repository.messages, REMOVAL);
    return repository.changes
      .map(({ path }) => path)
      .filter((path) => !matchesAny(path, notInUse))
      .filter((path) => matchesAny(path, [...SCHEMAS, ...FIXTURES]) && !approved.has(path))
      .flatMap((path): Problem[] =>
        changesTo(repository, path).map((message) => ({ path, message: `breaking: ${message}` })),
      );
  };
}
