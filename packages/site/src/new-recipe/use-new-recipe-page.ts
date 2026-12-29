import type { Household } from '@cooking-assistant/core';
import { useCallback } from 'preact/hooks';
import { peopleList } from '../api/private-lists.ts';
import type { Option } from '../components/choices.tsx';
import { useLoaded } from '../loading/use-loaded.ts';
import { invitable } from '../menu/who-is-coming.ts';
import { useServices } from '../services.ts';
import { useTalk, type TalkPage } from './use-talk.ts';

export interface NewRecipePage extends TalkPage {
  /** Who there is to choose from: nobody until the list arrives, and the screen works without it. */
  people: Option[];
}

const listed = (household: Household | null | undefined): Option[] =>
  household ? invitable(household) : [];

export function useNewRecipePage(): NewRecipePage {
  const { api } = useServices();
  const load = useCallback(async () => (await peopleList.read(api)).value, [api]);
  const { state } = useLoaded(load);
  return { ...useTalk(), people: listed(state.kind === 'ready' ? state.value : null) };
}
