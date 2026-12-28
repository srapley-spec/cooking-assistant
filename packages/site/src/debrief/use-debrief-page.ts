import type { Debrief, Proposal } from '@cooking-assistant/core';
import { useCallback } from 'preact/hooks';
import { getDebrief, getDeviceOwner } from '../api/assistant.ts';
import { useAssistant, type Conversation } from '../assistant/use-assistant.ts';
import { useHandOff, type HandOff } from '../assistant/use-hand-off.ts';
import { useProposals, type Proposals } from '../assistant/use-proposals.ts';
import { describeProposals } from '../assistant/words.ts';
import { membersOf } from '../household/members.ts';
import { useLoaded, type Loading } from '../loading/use-loaded.ts';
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
  debrief: Loading<DebriefKnown>;
  conversation: Conversation;
  handOff: HandOff;
  proposals: Proposals;
}

function publishingOf({ finished, published }: Debrief['cook']): DebriefKnown['publishing'] {
  if (published) return 'published';
  return finished ? 'ready' : 'not-ended';
}

const BY_VOICE =
  'Let’s talk over the meal we just cooked. Save what we thought, and propose any changes to the recipes.';

export function useDebriefPage(cook: string): DebriefPage {
  const { api, loadCatalogue } = useServices();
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
  const debrief = useLoaded(load);
  const isAboutCook = useCallback((proposal: Proposal) => proposal.cook === cook, [cook]);
  const proposals = useProposals(isAboutCook, debrief.reload);

  return {
    debrief,
    conversation: useAssistant({
      job: 'debrief',
      context: () => ({ cook }),
      inWords: (reply) => describeProposals(reply.proposals),
      onReply: proposals.loading.reload,
    }),
    handOff: useHandOff(BY_VOICE, () => {
      proposals.loading.reload();
      debrief.reload();
    }),
    proposals,
  };
}
