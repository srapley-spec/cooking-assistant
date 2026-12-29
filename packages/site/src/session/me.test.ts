import { expect, test } from 'vitest';
import { toMe } from './me.ts';

test('it says who the device is signed in as', () => {
  expect(toMe('sam').signedInAs).toBe('Signed in as Sam');
  expect(toMe('shared').signedInAs).toBe('Signed in, as a shared device');
  expect(toMe(null).signedInAs).toBe('Signed in');
});

test('a person has their initial until they choose a face, and nobody in particular has neither', () => {
  expect(toMe('robin')).toMatchObject({ initial: 'R', face: null });
  expect(toMe('robin', 'hooded').face).toBe('hooded');
  for (const nobody of ['shared', null]) {
    expect(toMe(nobody, 'hooded')).toMatchObject({ initial: null, face: null });
  }
});
