import { expect, test, vi } from 'vitest';
import type { Outcome } from '../platform/index.ts';
import { Session } from './session.ts';

function invent(stored: Record<string, string> = {}) {
  const values = new Map(Object.entries(stored));
  const setSession = vi.fn((): Promise<Outcome<void>> =>
    Promise.resolve({ ok: true, value: undefined }),
  );
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    removeItem: (key: string) => void values.delete(key),
  };
  return { values, setSession, open: () => new Session(storage, { setSession }) };
}

test('signing in is kept here and handed to the app', () => {
  const { setSession, open } = invent();
  open().start('example-token');
  expect(setSession).toHaveBeenLastCalledWith('example-token');
  expect(open().token.value).toBe('example-token');
});

test('a token that is kept signs in the next page, and leaves this one as it is', () => {
  const { setSession, open } = invent();
  const session = open();
  session.keep('example-token');
  expect(session.token.value).toBeNull();
  expect(setSession).toHaveBeenLastCalledWith('example-token');
  expect(open().token.value).toBe('example-token');
});

test('signing out leaves the token nowhere: not on screen, in storage or in the app', () => {
  const { values, setSession, open } = invent();
  const session = open();
  session.start('example-token');
  session.end();
  expect(session.token.value).toBeNull();
  expect([...values.values()]).toEqual([]);
  expect(setSession).toHaveBeenLastCalledWith(null);
});

test('each page load hands over what is stored again, in case the last time failed', () => {
  const { setSession, open } = invent();
  open().start('example-token');
  setSession.mockClear();
  open().handOver();
  expect(setSession).toHaveBeenCalledExactlyOnceWith('example-token');
});
