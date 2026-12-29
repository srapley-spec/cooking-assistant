import { render } from 'preact-render-to-string';
import { expect, test, vi } from 'vitest';
import { ServicesContext, type Services } from '../services.ts';
import { useProposals, type Proposals } from './use-proposals.ts';

test('a screen is told to look again after an accept, never after a reject', async () => {
  const ask = vi.fn(() => Promise.resolve(undefined));
  const onAccepted = vi.fn();
  let held: Proposals | undefined;
  function Screen() {
    held = useProposals({}, onAccepted);
    return null;
  }
  render(
    <ServicesContext.Provider value={{ api: { ask } } as unknown as Services}>
      <Screen />
    </ServicesContext.Provider>,
  );
  held?.reject('p1');
  await vi.waitFor(() => expect(ask).toHaveBeenCalledTimes(1));
  await Promise.resolve();
  expect(onAccepted).not.toHaveBeenCalled();
  await new Promise((settled) => setTimeout(settled));
  held?.accept('p2');
  await vi.waitFor(() => expect(onAccepted).toHaveBeenCalledTimes(1));
});
