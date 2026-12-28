/** The agreed examples in tests/contracts, and what it means for an answer to keep to one. */
import { expect } from 'vitest';

export interface Contract {
  name: string;
  request: { method: string; path: string; access: string; body?: unknown };
  responses: Record<string, { status: number; body?: unknown }>;
}

const files = import.meta.glob<Contract>('../../../tests/contracts/i{2,4,5}/*.json', {
  import: 'default',
  eager: true,
});

export const CONTRACTS = Object.values(files);

export function contract(name: string): Contract {
  const found = CONTRACTS.find((item) => item.name === name);
  if (!found) throw new Error(`No contract is named ${name}`);
  return found;
}

const kind = (value: unknown) => (Array.isArray(value) ? 'list' : typeof value);
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** What every item of a list has. A field only some of the examples have is optional. */
function commonItem(items: unknown[]): unknown {
  const [first = null, ...others] = items;
  if (!isRecord(first)) return first;
  const shared = ([key]: [string, unknown]) =>
    others.every((item) => isRecord(item) && Object.hasOwn(item, key));
  return Object.fromEntries(Object.entries(first).filter(shared));
}

/** Every field of the example has to be there with the same kind of value. Extra ones are fine. */
export function expectShape(actual: unknown, example: unknown, path = 'body'): void {
  if (example === null || actual === null) return;
  expect(kind(actual), path).toBe(kind(example));
  if (Array.isArray(example) && Array.isArray(actual)) {
    const pattern = commonItem(example);
    for (const [index, item] of actual.entries()) expectShape(item, pattern, `${path}[${index}]`);
  } else if (isRecord(example) && isRecord(actual)) {
    for (const [key, value] of Object.entries(example)) {
      expect(actual, path).toHaveProperty([key]);
      expectShape(actual[key], value, `${path}.${key}`);
    }
  }
}

export async function expectKept(response: Response, name: string, outcome: string) {
  const example = contract(name).responses[outcome];
  expect(response.status, `${name} ${outcome}`).toBe(example?.status);
  if (example?.body === undefined) expect(await response.text()).toBe('');
  else expectShape(await response.json(), example.body);
}
