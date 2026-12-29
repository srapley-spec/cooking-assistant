import { expect, test, vi } from 'vitest';
import type { NewFrozenThing } from '../api/freezer.ts';
import { saveDrawer } from './save-drawer.ts';

const thing = (id: string, quantity: number): NewFrozenThing => ({
  ...{ id, name: id, amount: { quantity, unit: 'bags' }, place: 'Shelf', kind: null },
  ...{ frozen: null, bestBefore: null, unsure: false },
});

test('what was put right after a save whose answer was lost is sent as a change', async () => {
  const saved = [
    { ...thing('peas', 2), revision: 1 },
    { ...thing('corn', 1), revision: 1 },
  ];
  const ask = vi.fn((method: string) =>
    Promise.resolve(method === 'POST' ? { things: saved } : {}),
  );
  await saveDrawer({ ask } as never, [thing('peas', 3), thing('corn', 1)]);
  const changes = ask.mock.calls.filter(([method]) => method === 'PUT') as unknown[][];
  expect(changes).toHaveLength(1);
  expect(changes[0]?.[1]).toContain('peas');
  expect(changes[0]?.[2]).toMatchObject({ revision: 1, thing: { amount: { quantity: 3 } } });
});
