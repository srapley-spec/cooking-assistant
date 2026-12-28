import { render } from 'preact-render-to-string';
import { expect, test } from 'vitest';
import { useSaving, type Saving } from './use-saving.ts';

/** The hook as a screen holds it after its first draw. */
function drawn(): Saving {
  let held: Saving | undefined;
  function Screen() {
    held = useSaving();
    return null;
  }
  render(<Screen />);
  if (!held) throw new Error('the screen was not drawn');
  return held;
}

test('a second save is ignored while the first is on its way, and not after it', async () => {
  const { run } = drawn();
  const done: string[] = [];
  const arrived = Promise.withResolvers<null>();
  const first = run(async () => {
    await arrived.promise;
    done.push('first');
  });
  const save = (name: string) => run(() => Promise.resolve(void done.push(name)));
  expect(await save('second')).toBe(false);
  arrived.resolve(null);
  expect(await first).toBe(true);
  expect(await save('third')).toBe(true);
  expect(done).toEqual(['first', 'third']);
});
