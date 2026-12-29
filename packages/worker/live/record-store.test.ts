import { genericKitchen } from '@cooking-assistant/core';
import { expect, test } from 'vitest';
import { newRecord } from './record.ts';
import { RecordStore } from './record-store.ts';

const record = newRecord(
  {
    ...{ id: 'cook', plan: null, pins: {}, mode: 'away', courses: [], steps: [] },
    ...{ prep: [], prepOnly: true, kitchen: genericKitchen, hotHolding: null },
  },
  '2031-01-05T09:00:00.000Z',
);
const storeOf = (kept: unknown) => new RecordStore({ get: () => kept } as unknown as SyncKvStorage);

test('a cook takes no changes while it is being ended, and can still be read', async () => {
  const store = storeOf(record);
  await store.closedWhile(() => {
    expect(() => store.running()).toThrow('has ended');
    expect(store.read()).toBe(record);
    return Promise.resolve();
  });
  expect(store.running()).toBe(record);
});

test('a cook that could not be ended can be changed again', async () => {
  const store = storeOf(record);
  await expect(store.closedWhile(() => Promise.reject(new Error('down')))).rejects.toThrow('down');
  expect(store.running()).toBe(record);
});
