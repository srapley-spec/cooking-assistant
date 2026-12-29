import type { StoredFrozenThing } from '@cooking-assistant/core';
import { expect, test } from 'vitest';
import type { NewFrozenThing } from '../api/freezer.ts';
import { DrawerSaver } from './save-drawer.ts';

const thing = (id: string, quantity: number): NewFrozenThing => ({
  ...{ id, name: id, amount: { quantity, unit: 'bags' }, place: 'Shelf', kind: null },
  ...{ frozen: null, bestBefore: null, unsure: false },
});

/** A Worker that saves, but whose first answer is lost. */
function freezerOnABadLine() {
  const saved = new Map<string, StoredFrozenThing>();
  const changes: string[] = [];
  let isFirst = true;
  const ask = (method: string, path: string, body?: Record<string, unknown>) => {
    const id = path.split('/')[3] ?? '';
    if (method === 'POST') {
      for (const one of body?.['things'] as NewFrozenThing[]) {
        if (!saved.has(one.id)) saved.set(one.id, { ...one, revision: 1 });
      }
      if (isFirst) {
        isFirst = false;
        return Promise.reject(new Error('No answer'));
      }
    } else if (method === 'PUT') {
      changes.push(path);
      if (path.endsWith('/gone')) saved.delete(id);
      else saved.set(id, { ...(body?.['thing'] as NewFrozenThing), id, revision: 2 });
    }
    return Promise.resolve({ things: [...saved.values()] });
  };
  const saver = new DrawerSaver({ ask } as never);
  const amounts = () => [...saved.values()].map(({ name, amount }) => [name, amount?.quantity]);
  return { saver, saved, changes, amounts };
}

test('what was put right or removed after a lost answer is what ends up saved', async () => {
  const { saver, amounts } = freezerOnABadLine();
  await expect(
    saver.save([thing('peas', 2), thing('mince', 1), thing('corn', 1)]),
  ).rejects.toThrow();
  await saver.save([thing('peas', 3), thing('corn', 1)]);
  expect(amounts()).toEqual([
    ['peas', 3],
    ['corn', 1],
  ]);
});

test('starting again after a lost answer leaves nothing behind', async () => {
  const { saver, amounts } = freezerOnABadLine();
  await expect(saver.save([thing('peas', 2)])).rejects.toThrow();
  await saver.takeBack();
  expect(amounts()).toEqual([]);
});

test('what somebody else changed in between is left as they have it', async () => {
  const { saver, saved, changes, amounts } = freezerOnABadLine();
  await expect(saver.save([thing('peas', 2), thing('corn', 1)])).rejects.toThrow();
  saved.set('peas', { ...thing('peas', 1), revision: 2 });
  saved.set('corn', { ...thing('corn', 5), revision: 2 });
  await saver.save([thing('peas', 3)]);
  expect(amounts()).toEqual([
    ['peas', 1],
    ['corn', 5],
  ]);
  expect(changes).toEqual([]);
});
