import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { librarySql } from './library-sql.ts';

const MIGRATION = new URL('../../packages/worker/migrations/0002_assistant.sql', import.meta.url);

test('the files go into the tables as they are, whatever is in them, and running it again is safe', () => {
  const files = [{ path: 'recipes/example.json', content: `{"name":"it's; DROP TABLE x -- é"}` }];
  const database = new DatabaseSync(':memory:');
  database.exec(readFileSync(MIGRATION, 'utf8'));
  database.exec(librarySql(files));
  database.exec(librarySql(files));
  const rows = database.prepare('SELECT path, content FROM data_files').all();
  expect(rows.map((row) => ({ ...row }))).toEqual(files);
  expect(database.prepare('SELECT count(*) AS n FROM data_head').get()).toMatchObject({ n: 1 });
});
