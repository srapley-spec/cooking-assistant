import type { DraftSummary, Proposal } from '@cooking-assistant/core';
import { useCallback } from 'preact/hooks';
import { getDrafts } from '../api/assistant.ts';
import { useProposals, type Proposals } from '../assistant/use-proposals.ts';
import type { LinkRowProps } from '../components/rows.tsx';
import { count } from '../format/words.ts';
import { useLoaded, type Loading } from '../loading/use-loaded.ts';
import { ROUTES, withQuery } from '../routes.ts';
import { useServices } from '../services.ts';

export interface DraftsPage {
  loading: Loading<LinkRowProps[]>;
  proposals: Proposals;
}

export const toDraftRow = ({ id, summary, flags }: DraftSummary): LinkRowProps => ({
  href: withQuery(ROUTES.drafts, { id }),
  title: summary,
  detail: flags.length === 0 ? 'Ready to check' : `${count(flags.length, 'thing')} to look at`,
});

const isWaiting = ({ status }: Proposal) => status === 'waiting';

/** Everything waiting for a yes or a no, wherever it came from. */
export function useDraftsPage(): DraftsPage {
  const { api } = useServices();
  const load = useCallback(async () => (await getDrafts(api)).map(toDraftRow), [api]);
  return { loading: useLoaded(load), proposals: useProposals(isWaiting) };
}
