/** Writes the TypeScript types for every schema, so a data shape is defined once: in `schemas/`. */
import { readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { compile, type JSONSchema } from 'json-schema-to-typescript';

const SCHEMAS = new URL('../schemas/', import.meta.url);
export const OUTPUT = new URL('../packages/core/src/generated/schemas.ts', import.meta.url);

export async function typesFromSchemas(): Promise<string> {
  const files = readdirSync(SCHEMAS).filter((name) => name.endsWith('.schema.json'));
  const root = {
    title: 'Schemas',
    type: 'object',
    additionalProperties: false,
    properties: Object.fromEntries(
      files
        .filter((name) => name !== 'common.schema.json')
        .sort()
        .map((name) => [name.replace('.schema.json', ''), { $ref: name }]),
    ),
  } as JSONSchema;
  return compile(root, 'Schemas', {
    cwd: fileURLToPath(SCHEMAS),
    bannerComment: '/* Generated from schemas/ by `npm run generate:types`. Do not edit. */',
    ignoreMinAndMaxItems: true,
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(OUTPUT, await typesFromSchemas());
}
