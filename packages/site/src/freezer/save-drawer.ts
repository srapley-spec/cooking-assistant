import type { FrozenThing } from '@cooking-assistant/core';
import { addToFreezer, changeFrozen, type NewFrozenThing } from '../api/freezer.ts';
import type { ApiClient } from '../api/client.ts';

const facts = (thing: FrozenThing): string => {
  const { name, amount, place, kind, frozen, bestBefore, unsure } = thing;
  const much = amount && [amount.quantity, amount.unit];
  return JSON.stringify([name, much, place, kind, frozen?.from, frozen?.to, bestBefore, unsure]);
};

/**
 * Saves a drawer, whether or not an earlier try arrived. The Worker passes over what it has already,
 * so anything put right between the two tries is sent again as a change.
 */
export async function saveDrawer(
  api: Pick<ApiClient, 'ask'>,
  drawer: NewFrozenThing[],
): Promise<void> {
  const { things } = await addToFreezer(api, drawer);
  for (const { id, ...thing } of drawer) {
    const saved = things.find((one) => one.id === id);
    if (saved && facts(saved) !== facts(thing)) {
      await changeFrozen(api, { id, revision: saved.revision, thing });
    }
  }
}
