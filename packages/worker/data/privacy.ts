/** The mechanical part of keeping private things out of the public data repository. */
import type { Problem } from '@cooking-assistant/core';
import rules from '../../../tools/config/privacy.json';

const MAKES = new RegExp(`(?<!\\w)(${rules.equipmentMakes.join('|')})(?!\\w)`);

/** What must not be published, found anywhere in a document. It cannot spot a person's name. */
export function privacyProblems(value: unknown, path = ''): Problem[] {
  if (typeof value === 'string') {
    const make = MAKES.exec(value)?.[1];
    return make ? [{ path, message: `names an equipment make: ${make}` }] : [];
  }
  if (typeof value !== 'object' || value === null) return [];
  return Object.entries(value).flatMap(([key, inner]) => {
    const where = path ? `${path}/${key}` : key;
    const isPrivate = !Array.isArray(value) && rules.privateFields.includes(key);
    return [
      ...(isPrivate ? [{ path: where, message: `"${key}" is private` }] : []),
      ...privacyProblems(inner, where),
    ];
  });
}
