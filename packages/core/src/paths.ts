/** Finds and changes one value in a document by its path, as adaptations and proposals name it. */
import { lookup } from './lookup.ts';

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Items are found by their id, or for a part by its recipe; otherwise by position from 0. */
const nameOf = (item: unknown) => (isObject(item) ? (item['id'] ?? item['recipe']) : undefined);

function positionOf(list: unknown[], key: string): number {
  const named = list.findIndex((item) => nameOf(item) === key);
  if (named >= 0) return named;
  return /^\d+$/.test(key) && Number(key) < list.length ? Number(key) : -1;
}

/** In each of these, `undefined` means the path leads nowhere. The value it starts from is never changed. */
function replaceInList(list: unknown[], [key = '', ...rest]: string[], value: unknown) {
  const at = positionOf(list, key);
  if (at < 0) return rest.length === 0 && nameOf(value) === key ? [...list, value] : undefined;
  if (rest.length === 0) return value === null ? list.toSpliced(at, 1) : list.with(at, value);
  const inner = replaceIn(list[at], rest, value);
  return inner === undefined ? undefined : list.with(at, inner);
}

function replaceInObject(target: Json, [key = '', ...rest]: string[], value: unknown) {
  if (rest.length > 0) {
    const inner = replaceIn(lookup(target, key), rest, value);
    return inner === undefined ? undefined : { ...target, [key]: inner };
  }
  if (value !== null) return { ...target, [key]: value };
  return Object.fromEntries(Object.entries(target).filter(([name]) => name !== key));
}

function replaceIn(target: unknown, keys: string[], value: unknown): unknown {
  if (Array.isArray(target)) return replaceInList(target, keys, value);
  return isObject(target) ? replaceInObject(target, keys, value) : undefined;
}

/** The value at a path such as `steps/roast/probes/0/target`, or `undefined` if there is none. */
export function valueAt(document: object, path: string): unknown {
  return path.split('/').reduce<unknown>((inner, key) => {
    if (Array.isArray(inner)) return (inner as unknown[])[positionOf(inner, key)];
    return isObject(inner) ? lookup(inner, key) : undefined;
  }, document);
}

/**
 * A new document with one value changed. `null` removes it, and an object with a new id is added
 * to its list. `undefined` means the path leads nowhere. The result still has to be validated.
 */
export const withValueAt = <T extends object>(
  document: T,
  path: string,
  value: unknown,
): T | undefined => replaceIn(document, path.split('/'), value) as T | undefined;
