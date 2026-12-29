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
  ...{ person: 'sam', people: ['sam', 'laura', 'shared'] },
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
  const { here, devices } = toDevicesView(ways());
  expect(here).toMatchObject({ detail: 'Sam · This device', remove: 'Sign out here' });
  expect(devices).toMatchObject([{ remove: 'Sign out Device two' }]);
});

test('only a device that is one person’s can have a passkey', () => {
  expect(toDevicesView(ways()).isOnePersons).toBe(true);
  expect(toDevicesView(ways({ person: 'shared' })).isOnePersons).toBe(false);
});

test('a person’s own page has their face and what they like, and a shared one neither', () => {
  expect(toDevicesView(ways({ face: 'hooded' }))).toMatchObject({
    me: { name: 'Sam', face: 'hooded' },
    tastes: '/people/?id=sam',
  });
  const shared = toDevicesView(ways({ person: 'shared' }));
  expect(shared).toMatchObject({ me: { face: null, initial: null }, tastes: null });
});

test('an assistant that gives no proper address is still listed', () => {
  const connectors = [{ id: 'c', person: 'sam', client: 'not an address', connectedAt: at }];
  expect(toDevicesView(ways({ connectors })).assistants[0]?.title).toBe('not an address');
});

test('a passkey counts as the person’s only if it is theirs', () => {
  expect(toDevicesView(ways()).hasPasskey).toBe(true);
  expect(toDevicesView(ways({ person: 'laura' })).hasPasskey).toBe(false);
});

test('anyone can be let in, and a shared screen is worded as one', () => {
  expect(toDevicesView(ways()).invitees.map(({ label }) => label)).toEqual([
    'Sam',
    'Laura',
    'A shared screen',
  ]);
});
