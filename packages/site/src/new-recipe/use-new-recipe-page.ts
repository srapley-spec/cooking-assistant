import type { Household } from '@cooking-assistant/core';
import { useCallback, useState } from 'preact/hooks';
import { peopleList } from '../api/private-lists.ts';
import { useAssistant, type Conversation } from '../assistant/use-assistant.ts';
import { useLoaded, type Loaded } from '../loading/use-loaded.ts';
import { useServices } from '../services.ts';

const DRAFT_READY =
  'Your recipe is ready to look at. Nobody has cooked it yet, and nothing is saved until you save it.';
const NO_DRAFT = 'No recipe came back. Try asking for it another way.';

export interface NewRecipePage {
  conversation: Conversation;
  /** Who there is to choose from. The screen works without it. */
  people: Loaded<Household>;
  /** The ids of whoever is chosen. With none, everybody listed counts. */
  eating: string[];
  setEating: (id: string, on: boolean) => void;
  /** The id of the draft that came back. */
  draft: string | null;
}

export function useNewRecipePage(): NewRecipePage {
  const { api } = useServices();
  const load = useCallback(async () => (await peopleList.read(api)).value, [api]);
  const { state: people } = useLoaded(load);
  const [eating, setEating] = useState<string[]>([]);
  const [draft, setDraft] = useState<string | null>(null);

  const conversation = useAssistant({
    job: 'invent',
    context: () => (eating.length === 0 ? {} : { coming: { ids: eating, others: 0 } }),
    inWords: (reply) => (reply.draft ? DRAFT_READY : NO_DRAFT),
    onReply: (reply) => setDraft(reply.draft?.id ?? null),
  });

  return {
    conversation: {
      ...conversation,
      again: () => {
        setDraft(null);
        conversation.again();
      },
    },
    people,
    eating,
    setEating: (id, on) =>
      setEating((were) => [...were.filter((one) => one !== id), ...(on ? [id] : [])]),
    draft,
  };
}
