import { expect, test } from 'vitest';
import { EditQueue, type Drawn, type Revised } from './edit-queue.ts';

const plusOne = (n: number) => n + 1;

/** A document that is one number, and a Worker that answers when it is told to. */
function invent() {
  const sent: Revised<number>[] = [];
  const answers: ((error?: Error) => void)[] = [];
  const shown: Drawn<number>[] = [];
  const queue = new EditQueue<number>((next) => {
    sent.push(next);
    return new Promise((resolve, reject) => {
      answers.push((error) =>
        error ? reject(error) : resolve({ ...next, revision: next.revision + 1 }),
      );
    });
  });
  queue.read({ revision: 1, value: 0 });
  const add = (change = plusOne) => queue.add(change, (document) => shown.push(document));
  const answer = async (error?: Error) => {
    await expect.poll(() => answers.length).toBeGreaterThan(0);
    answers.shift()?.(error);
  };
  return { queue, sent, shown, add, answer };
}

test('two quick taps both count, shown at once and saved in turn', async () => {
  const { queue, sent, shown, add, answer } = invent();
  const taps = [add(), add()];
  expect(shown.at(-1)?.value).toBe(2);
  await answer();
  await expect(taps[0]).resolves.toBe(true);
  expect(shown.at(-1)?.value).toBe(2);
  expect(queue.isIdle).toBe(false);
  await answer();
  await expect(taps[1]).resolves.toBe(true);
  expect(sent).toEqual([
    { revision: 1, value: 1 },
    { revision: 2, value: 2 },
  ]);
  expect(queue.isIdle).toBe(true);
});

test('a refused change is taken back, with those made on top of it', async () => {
  const { sent, shown, add, answer } = invent();
  const taps = [add(), add()];
  const refused = expect(taps[0]).rejects.toThrow('refused');
  await answer(new Error('refused'));
  await refused;
  await expect(taps[1]).resolves.toBe(false);
  expect(shown.at(-1)).toMatchObject({ revision: 1, value: 0 });
  expect(sent).toHaveLength(1);
});

test('reading again is told apart from saving, so that a form knows to start again', async () => {
  const { queue, shown, add, answer } = invent();
  const tap = add();
  await answer();
  await tap;
  expect(shown.at(-1)?.reading).toBe(1);
  expect(queue.read({ revision: 9, value: 5 }).reading).toBe(2);
});
