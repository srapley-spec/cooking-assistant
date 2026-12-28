import openSqlite from 'sql.js/dist/sql-asm.js';
import { expect, test } from 'vitest';
import { asD1 } from './database.ts';

async function open() {
  const sqlite = await openSqlite();
  const database = new sqlite.Database();
  database.run('CREATE TABLE things (id INTEGER PRIMARY KEY, name TEXT NOT NULL)');
  return asD1(database);
}

test('what is written can be read, and says how many rows it changed', async () => {
  const db = await open();
  const add = db.prepare('INSERT INTO things (name) VALUES (?)');
  expect((await add.bind("it's").run()).meta.changes).toBe(1);
  expect(await db.prepare('SELECT name FROM things').first()).toEqual({ name: "it's" });
  expect(await db.prepare('SELECT name FROM things WHERE id = 9').first()).toBeNull();
});

test('several changes sent together all happen or none do', async () => {
  const db = await open();
  const add = db.prepare('INSERT INTO things (name) VALUES (?)');
  await expect(db.batch([add.bind('one'), add.bind(null)])).rejects.toThrow('NOT NULL');
  expect((await db.prepare('SELECT * FROM things').all()).results).toEqual([]);
});
