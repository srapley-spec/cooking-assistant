import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const ROOT = fileURLToPath(new URL('../..', import.meta.url));

export function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(new URL(path, `file://${ROOT}`), 'utf8')) as T;
}

export function toolConfig<T>(name: string): T {
  return readJson<T>(`tools/config/${name}.json`);
}
