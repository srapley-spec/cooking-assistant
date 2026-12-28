import type { KeyValueStorage } from '../../site/src/live/kept.ts';

/** Forgotten when the page closes, as the server inside it is. */
export function memoryStorage(): KeyValueStorage {
  const held = new Map<string, string>();
  return {
    getItem: (key) => held.get(key) ?? null,
    setItem: (key, value) => void held.set(key, value),
    removeItem: (key) => void held.delete(key),
  };
}
