import { expect, test } from 'vitest';
import { pageAddress } from './address.ts';

/** A window's history, and nothing else of it. */
function inventWindow() {
  const states: unknown[] = [null];
  let at = 0;
  let onBack: (event: { state: unknown }) => void = () => undefined;
  const history = {
    pushState(state: unknown) {
      states.splice(++at, states.length, state);
    },
    replaceState(state: unknown) {
      states[at] = state;
    },
  };
  const host = {
    history,
    scrollTo: () => undefined,
    addEventListener: (_: string, listener: typeof onBack) => {
      onBack = listener;
    },
  };
  const back = () => onBack({ state: states[--at] });
  return { host: host as unknown as Window, back };
}

test('back goes to the screen before, with what was searched there', () => {
  const { host, back } = inventWindow();
  const address = pageAddress(host, '/');
  address.go('/recipes/?text=leeks');
  address.go('/cook/');
  back();
  expect([address.path, address.search]).toEqual(['/recipes/', '?text=leeks']);
  back();
  expect(address.path).toBe('/');
});

test('noting a search changes the address without starting the screen again', () => {
  const { host } = inventWindow();
  const address = pageAddress(host, '/recipes/');
  const before = address.opened.value;
  address.note('/recipes/?text=leeks');
  expect([address.search, address.opened.value]).toEqual(['?text=leeks', before]);
  address.go('/recipes/');
  expect(address.opened.value).toBe(before + 1);
});
