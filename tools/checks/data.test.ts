import { expect, test } from 'vitest';
import { inventRepository } from '../lib/invented-repository.ts';
import { dataCheck } from './data.ts';

const SCHEMA = 'schemas/thing.schema.json';
const check = dataCheck([{ schema: SCHEMA, valid: ['good/*.json'], invalid: ['bad/*.json'] }]);
const files = {
  [SCHEMA]: JSON.stringify({ type: 'object', required: ['id'] }),
  'good/a.json': '{"id":1}',
  'bad/a.json': '{}',
};
const checkWith = (more: Record<string, string>) =>
  check(inventRepository({ files: { ...files, ...more } }));

test('good files pass and bad examples are refused', () => {
  expect(checkWith({})).toEqual([]);
});

test('a data file that breaks its schema says how', () => {
  expect(checkWith({ 'good/b.json': '{}' })).toEqual([
    { path: 'good/b.json', message: " must have required property 'id'" },
  ]);
});

test('a bad example that is accepted means the schema stopped checking', () => {
  expect(checkWith({ 'bad/b.json': '{"id":1}' })).toMatchObject([{ path: 'bad/b.json' }]);
});

test('a schema with no examples, or not listed, is a gap', () => {
  expect(check(inventRepository({ files: { [SCHEMA]: '{}' } }))).toHaveLength(2);
  expect(checkWith({ 'schemas/other.schema.json': '{}' })).toMatchObject([
    { path: 'schemas/other.schema.json' },
  ]);
});
