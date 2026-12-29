/** Asking what to cook with something in the freezer. */
import { isCooking, type StoredFrozenThing } from '@cooking-assistant/core';
import { useEffect, useState } from 'preact/hooks';
import { getFreezer } from '../api/freezer.ts';
import { ROUTES, withQuery } from '../routes.ts';
import { useServices } from '../services.ts';
import { amountText } from './amounts.ts';

/** Only its id goes in the address, because what is in the freezer is private. */
export const ideasLink = (thing: StoredFrozenThing): string | null =>
  isCooking(thing) ? withQuery(ROUTES.newRecipe, { freezer: thing.id }) : null;

/** "Leeks to use up from the freezer, 500g." The amount is left out when a meal is keeping some. */
export function askFor({ name, amount, keptFor = [] }: StoredFrozenThing): string {
  const size = amount && keptFor.length === 0 ? `, ${amountText(amount)}` : '';
  return `${name} to use up from the freezer${size}.`;
}

/**
 * Puts the words for one thing in the box, and gives the thing. When it cannot be read the box is as
 * it always is.
 */
export function useAskFor(
  id: string | undefined,
  offer: (words: string) => void,
): StoredFrozenThing | null {
  const { api } = useServices();
  const [asked, setAsked] = useState<StoredFrozenThing | null>(null);
  useEffect(() => {
    if (id === undefined) return;
    getFreezer(api).then(
      (things) => {
        const thing = things.find((one) => one.id === id);
        if (!thing) return;
        setAsked(thing);
        offer(askFor(thing));
      },
      () => undefined,
    );
  }, [api, id, offer]);
  return asked;
}
