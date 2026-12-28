/**
 * Test plan section 6a. Mechanical and limited: it cannot spot a name typed into free text, so
 * whoever adds a file still checks it against the list in CLAUDE.md.
 */
import { toolConfig } from '../lib/config.ts';
import { matchesAnyCase } from '../lib/globs.ts';
import { hasLocation } from '../lib/image-location.ts';
import type { Check, Problem, Repository } from '../lib/repository.ts';

interface PrivacyRules {
  ignore: string[];
  equipmentMakes: string[];
  forbiddenPaths: string[];
  publicData: string[];
  privateFields: string[];
  images: string[];
  forbiddenImages: string[];
}

function fieldsOf(value: unknown): string[] {
  if (typeof value !== 'object' || value === null) return [];
  const own = Array.isArray(value) ? [] : Object.keys(value);
  return [...own, ...Object.values(value).flatMap(fieldsOf)];
}

function makesIn(path: string, text: string, makes: string[]): Problem[] {
  const pattern = new RegExp(`(?<!\\w)(${makes.join('|')})(?!\\w)`);
  return text.split('\n').flatMap((line, index) => {
    const make = line.match(pattern)?.[1];
    return make ? [{ path, line: index + 1, message: `names an equipment make: ${make}` }] : [];
  });
}

function privateFieldsIn(path: string, text: string, privateFields: string[]): Problem[] {
  const found = new Set(
    fieldsOf(JSON.parse(text)).filter((field) => privateFields.includes(field)),
  );
  return [...found].map((field) => ({ path, message: `has the private field "${field}"` }));
}

function problemsIn(repository: Repository, path: string, rules: PrivacyRules): Problem[] {
  if (matchesAnyCase(path, rules.forbiddenPaths)) {
    return [{ path, message: 'is a kind of file that must never be in this public repository' }];
  }
  if (matchesAnyCase(path, rules.forbiddenImages)) {
    return [{ path, message: 'cannot be checked for a location. Convert it to JPEG first.' }];
  }
  if (matchesAnyCase(path, rules.images)) {
    return hasLocation(repository.readBytes(path))
      ? [{ path, message: 'carries the place it was taken. Strip its location data.' }]
      : [];
  }
  const text = repository.read(path);
  return [
    ...makesIn(path, text, rules.equipmentMakes),
    ...(matchesAnyCase(path, rules.publicData)
      ? privateFieldsIn(path, text, rules.privateFields)
      : []),
  ];
}

export function privacyCheck(rules: PrivacyRules = toolConfig('privacy')): Check {
  return (repository) =>
    repository.files
      .filter((path) => !matchesAnyCase(path, rules.ignore))
      .flatMap((path) => problemsIn(repository, path, rules));
}
