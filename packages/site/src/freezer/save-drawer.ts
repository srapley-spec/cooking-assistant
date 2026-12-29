import { omit, type FrozenThing, type StoredFrozenThing } from '@cooking-assistant/core';
import {
  addToFreezer,
  changeFrozen,
  getFreezer,
  setGone,
  type NewFrozenThing,
} from '../api/freezer.ts';
import type { ApiClient } from '../api/client.ts';

const facts = (thing: FrozenThing): string => {
  const { name, amount, place, kind, frozen, bestBefore, unsure } = thing;
  const much = amount && [amount.quantity, amount.unit];
  return JSON.stringify([name, much, place, kind, frozen?.from, frozen?.to, bestBefore, unsure]);
};

/**
 * Saves one drawer, however many tries it takes. A try whose answer was lost may still have been
 * saved, so everything tried is remembered, and what was put right or removed since is sent too.
 */
export class DrawerSaver {
  private readonly api: Pick<ApiClient, 'ask'>;
  /** Everything each thing has been sent as. */
  private readonly tried = new Map<string, Set<string>>();

  constructor(api: Pick<ApiClient, 'ask'>) {
    this.api = api;
  }

  async save(drawer: readonly NewFrozenThing[]): Promise<void> {
    for (const thing of drawer) {
      const sent = this.tried.get(thing.id) ?? new Set();
      this.tried.set(thing.id, sent.add(facts(thing)));
    }
    const { things } = await addToFreezer(this.api, [...drawer]);
    await this.putRight(things, drawer);
  }

  /** Takes back whatever a try without an answer may have saved. */
  async takeBack(): Promise<void> {
    if (this.tried.size > 0) await this.putRight(await getFreezer(this.api), []);
  }

  private async putRight(
    saved: readonly StoredFrozenThing[],
    drawer: readonly NewFrozenThing[],
  ): Promise<void> {
    for (const { id, revision, ...is } of saved) {
      // Anything not as it was sent has been changed by somebody else since, and theirs is kept.
      if (!this.tried.get(id)?.has(facts(is))) continue;
      const wanted = drawer.find((one) => one.id === id);
      if (!wanted) await setGone(this.api, id, 'mistake');
      else if (facts(wanted) !== facts(is)) {
        await changeFrozen(this.api, { id, revision, thing: omit(wanted, ['id']) });
      }
    }
    this.tried.clear();
  }
}
