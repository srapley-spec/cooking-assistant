import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { OUTPUT, typesFromSchemas } from './generate-types.ts';

test('the committed types match the schemas: run `npm run generate:types` if not', async () => {
  expect(readFileSync(OUTPUT, 'utf8')).toBe(await typesFromSchemas());
});
