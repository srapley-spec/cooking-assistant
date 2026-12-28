import { expect, test } from 'vitest';
import { inventRepository } from '../lib/invented-repository.ts';
import { compatibilityCheck, schemaChanges } from './compatibility.ts';

const schema = {
  description: 'A thing',
  type: 'object',
  required: ['id'],
  properties: { id: { type: 'string' }, size: { enum: ['s', 'm'] } },
};
const { id, size } = schema.properties;

test.each([
  ['a new optional field', { properties: { id, size, colour: { type: 'string' } } }],
  ['a new allowed value', { properties: { id, size: { enum: ['s', 'm', 'l'] } } }],
  ['something no longer required', { required: [] }],
  ['new wording', { description: 'One thing' }],
  ['a first definition', { $defs: { extra: { type: 'number' } } }],
])('%s is an addition', (_, change) => {
  expect(schemaChanges(schema, { ...schema, ...change })).toEqual([]);
});

test.each([
  ['a removed field', { properties: { id } }, '/properties/size was removed'],
  [
    'a changed type',
    { properties: { id: { type: 'number' }, size } },
    '/properties/id/type changed',
  ],
  [
    'a value no longer allowed',
    { properties: { id, size: { enum: ['s'] } } },
    'no longer allows "m"',
  ],
  ['a newly required field', { required: ['id', 'size'] }, 'now requires "size"'],
  ['a new limit', { additionalProperties: false }, '/additionalProperties was added'],
])('%s is breaking', (_, change, message) => {
  expect(schemaChanges(schema, { ...schema, ...change })).toEqual([
    expect.stringContaining(message),
  ]);
});

const check = compatibilityCheck({ notInUse: ['schemas/draft.json'] });
const FIXTURE = 'tests/contracts/i2/state.json';

test('a published fixture can be neither edited nor deleted, but a new one can be added', () => {
  const base = { [FIXTURE]: '{"v":1}' };
  const edited = inventRepository({ base, files: { [FIXTURE]: '{"v":2}' } });
  const deleted = inventRepository({ base });
  const added = inventRepository({ base, files: { ...base, 'tests/contracts/i2/new.json': '{}' } });
  expect(check(edited)).toMatchObject([{ path: FIXTURE }]);
  expect(check(deleted)).toMatchObject([{ path: FIXTURE }]);
  expect(check(added)).toEqual([]);
});

test('a removal Sam approved passes', () => {
  const messages = [`Removes contract: ${FIXTURE} — Sam approved 2027-01-02`];
  expect(check(inventRepository({ base: { [FIXTURE]: '{}' }, messages }))).toEqual([]);
});

test('a contract not in use yet may change, and only that one', () => {
  const [draft, live] = ['schemas/draft.json', 'schemas/live.json'];
  const base = { [draft]: '{"type":"object"}', [live]: '{"type":"object"}' };
  const files = { [draft]: '{"type":"array"}', [live]: '{"type":"array"}' };
  expect(check(inventRepository({ base, files }))).toMatchObject([{ path: live }]);
});
