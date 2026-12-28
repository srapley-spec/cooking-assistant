import type { Household, Proposal } from '@cooking-assistant/core';
import { useCallback, useState } from 'preact/hooks';
import { peopleList } from '../api/private-lists.ts';
import { useAssistant, type Conversation } from '../assistant/use-assistant.ts';
import { useProposals, type Proposals } from '../assistant/use-proposals.ts';
import { describeProposals } from '../assistant/words.ts';
import type { Catalogue } from '../catalogue/catalogue.ts';
import { both, useLoaded, type Loaded } from '../loading/use-loaded.ts';
import { useServices } from '../services.ts';
import { addGroup, addPerson, idFor } from './edit-household.ts';
import { toPeopleLists, toWhoView, type PeopleLists, type WhoView } from './people-view.ts';
import { usePrivateList } from './use-private-list.ts';

export interface ReadyPeople extends PeopleLists {
  /** Who is open, if anyone. */
  who: WhoView | undefined;
}

export interface PeoplePage {
  state: Loaded<ReadyPeople>;
  saving: boolean;
  problem: string | null;
  save: (change: (household: Household) => Household) => Promise<boolean>;
  open: (id: string | undefined) => void;
  add: (what: 'person' | 'group', name: string) => Promise<boolean>;
  assistant: Conversation;
  proposals: Proposals;
}

const ADD = { person: addPerson, group: addGroup };
const isPreference = ({ kind }: Proposal): boolean => kind === 'preference';

function toReady(
  household: Household,
  { recipes }: Catalogue,
  picked: string | undefined,
): ReadyPeople {
  return {
    ...toPeopleLists(household),
    who: picked === undefined ? undefined : toWhoView(household, picked, recipes),
  };
}

export function usePeoplePage(asked: string | undefined): PeoplePage {
  const { loadCatalogue } = useServices();
  const list = usePrivateList(peopleList);
  const catalogue = useLoaded(loadCatalogue);
  const [picked, open] = useState(asked);
  const proposals = useProposals(isPreference, list.reload);
  const { reload } = proposals.loading;
  const assistant = useAssistant({
    job: 'preference',
    context: () => ({}),
    inWords: (reply) => describeProposals(reply.proposals),
    onReply: useCallback(() => reload(), [reload]),
  });

  const { state, saving, problem, save } = list;
  const loaded = both(state, catalogue.state);
  const ready: Loaded<ReadyPeople> =
    loaded.kind === 'ready'
      ? { kind: 'ready', value: toReady(loaded.value[0].value, loaded.value[1], picked) }
      : loaded;

  const add: PeoplePage['add'] = async (what, name) => {
    if (state.kind !== 'ready') return false;
    const id = idFor(state.value.value, name);
    const saved = await save((household) => ADD[what](household, name));
    if (saved) open(id);
    return saved;
  };
  return { state: ready, saving, problem, save, open, add, assistant, proposals };
}
