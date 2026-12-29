import { expect, test } from 'vitest';
import type { WaysIn } from '../api/passkeys.ts';
import { toDevicesView } from './devices-view.ts';

const at = '2027-01-03T12:00:00.000Z';
const device = (id: string, person: string) => ({
  id,
  name: `Device ${id}`,
  person,
  lastUsedAt: at,
});

const ways = (over: Partial<WaysIn> = {}): WaysIn => ({
  passkeys: [{ id: 'p', person: 'sam', name: 'iPhone', addedAt: at, lastUsedAt: at }],
  needsProof: false,
  devices: [device('one', 'sam'), device('two', 'shared')],
  thisDevice: 'one',
  connectors: [
    { id: 'c', person: 'laura', client: 'https://chat.example.test/x', connectedAt: at },
  ],
  ...over,
});

test('each way in says whose it is and when it was used', () => {
  const view = toDevicesView(ways());
  expect(view.passkeys).toMatchObject([
    { title: 'Sam, from iPhone', detail: 'Last used Sunday 3 January' },
  ]);
  expect(view.assistants).toMatchObject([
    { title: 'chat.example.test', detail: 'Laura · Connected Sunday 3 January' },
  ]);
});

test('this device is named as such, and signing it out is worded differently', () => {
  const [here, other] = toDevicesView(ways()).devices;
  expect(here).toMatchObject({ detail: 'Sam · This device', remove: 'Sign out here' });
  expect(other).toMatchObject({ remove: 'Sign out Device two' });
});

test('only a device that is one person’s can have a passkey', () => {
  expect(toDevicesView(ways()).isOnePersons).toBe(true);
  expect(toDevicesView(ways({ thisDevice: 'two' })).isOnePersons).toBe(false);
  expect(toDevicesView(ways({ thisDevice: 'gone' })).isOnePersons).toBe(false);
});

test('an assistant that gives no proper address is still listed', () => {
  const connectors = [{ id: 'c', person: 'sam', client: 'not an address', connectedAt: at }];
  expect(toDevicesView(ways({ connectors })).assistants[0]?.title).toBe('not an address');
});
