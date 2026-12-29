/** The way into the freezer from Week, which says when something in it wants using. */
import { useFirst, type StoredFrozenThing } from '@cooking-assistant/core';
import { useCallback, useEffect } from 'preact/hooks';
import { getFreezer } from '../api/freezer.ts';
import type { LinkRowProps } from '../components/rows.tsx';
import { count } from '../format/words.ts';
import { useLoaded } from '../loading/use-loaded.ts';
import { ROUTES } from '../routes.ts';
import { useServices } from '../services.ts';

/** Always two lines, so that nothing below it moves when the list arrives. */
const LINK: LinkRowProps = {
  href: ROUTES.freezer,
  title: 'In the freezer',
  detail: 'What is there, and what to use first',
};

export function freezerLink(things: readonly StoredFrozenThing[], today: string): LinkRowProps {
  if (things.length === 0) return { ...LINK, detail: 'List what is in it, a drawer at a time' };
  const past = useFirst(things, today).filter(({ keeping }) => keeping.state === 'past-best');
  if (past.length === 0) return LINK;
  const said = `${count(past.length, 'thing')} past ${past.length === 1 ? 'its' : 'their'} best`;
  // Nothing is said about whether something nobody can name is safe.
  const isKnown = past.every(({ thing }) => !thing.unsure);
  return { ...LINK, detail: isKnown ? `${said}, still safe` : said };
}

/** Until the list is here, and when it cannot be read, it is a plain link. */
export function useFreezerLink(today: string): LinkRowProps {
  const { api, platform } = useServices();
  const load = useCallback(() => getFreezer(api), [api]);
  const { state, reload } = useLoaded(load, { keep: true });
  useEffect(() => platform.on('app.foreground', reload), [platform, reload]);
  return state.kind === 'ready' ? freezerLink(state.value, today) : LINK;
}
