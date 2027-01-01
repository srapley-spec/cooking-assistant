import type { Debrief } from '@cooking-assistant/core';
import { useCallback, useState } from 'preact/hooks';
import { getDebrief, getDeviceOwner } from '../api/assistant.ts';
import { useAssistant, type Conversation } from '../assistant/use-assistant.ts';
import { useHandOff, type HandOff } from '../assistant/use-hand-off.ts';
import { useProposals, type Proposals } from '../assistant/use-proposals.ts';
import { describeProposals } from '../assistant/words.ts';
import { membersOf } from '../household/members.ts';
import type { ProblemWords } from '../loading/problem-text.ts';
import { useLoaded, type Loading } from '../loading/use-loaded.ts';
import { useSaving } from '../loading/use-saving.ts';
import { useMeal, type Meal } from '../meal/use-meal.ts';
import { afterDeleting } from '../routes.ts';
import { useServices } from '../services.ts';
import { toDebriefView, type DebriefView } from './debrief-view.ts';

export interface DebriefKnown {
  cook: Debrief['cook'];
  view: DebriefView;
  /** Whether it can be made public, or why not. */
  publishing: 'not-ended' | 'published' | 'ready';
  owner: string | null;
  people: string[];
}

export interface DebriefPage {
  meal: Meal;
  debrief: Loading<DebriefKnown>;
  /** Asks for the debrief again after something was saved. */
  refresh: () => void;
  /** Goes up each time something is saved, because the public record may then differ. */
  saves: number;
  conversation: Conversation;
  handOff: HandOff;
  proposals: Proposals;
  /** Takes the cook out of the app. Home then offers to put it back. */
  remove: () => void;
  removing: boolean;
  /** Why it could not be removed. */
  removeProblem: string | null;
}

function publishingOf({ finished, published }: Debrief['cook']): DebriefKnown['publishing'] {
  if (published) return 'published';
  return finished ? 'ready' : 'not-ended';
}

const PROBLEMS: ProblemWords = {
  'not-found': 'The app has no record of this meal, so there is nothing to talk over.',
};

const BY_VOICE =
  'Let’s talk over the meal we just cooked. Save what we thought, and propose any changes to the recipes.';

export function useDebriefPage(cook: string): DebriefPage {
  const { api, address, loadCatalogue } = useServices();
  const removal = useSaving();
  const load = useCallback(async (): Promise<DebriefKnown> => {
    const [debrief, library, owner] = await Promise.all([
      getDebrief(api, cook),
      loadCatalogue(),
      getDeviceOwner(api),
    ]);
    const people = membersOf(owner.people);
    return {
      cook: debrief.cook,
      view: toDebriefView(debrief, library),
      publishing: publishingOf(debrief.cook),
      owner: people.includes(owner.person) ? owner.person : null,
      people,
    };
  }, [api, loadCatalogue, cook]);
  const debrief = useLoaded(load, { keep: true, words: PROBLEMS });
  const [saves, setSaves] = useState(0);
  const { reload } = debrief;
  const refresh = useCallback(() => {
    setSaves((n) => n + 1);
    reload();
  }, [reload]);
  const proposals = useProposals({ cook }, refresh);

  return {
    meal: useMeal('after', { cookId: cook }),
    debrief,
    refresh,
    saves,
    conversation: useAssistant({
      job: 'debrief',
      context: () => ({ cook }),
      inWords: describeProposals,
      onReply: proposals.loading.reload,
    }),
    handOff: useHandOff(BY_VOICE, () => {
      proposals.loading.reload();
      refresh();
    }),
    proposals,
    remove: () =>
      void removal
        .run(() => api.deleteCook(cook))
        .then((gone) => gone && address.replace(afterDeleting(cook))),
    removing: removal.saving,
    removeProblem: removal.problem,
  };
}
