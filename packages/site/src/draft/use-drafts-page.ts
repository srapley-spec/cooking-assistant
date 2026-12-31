import type { DraftSummary } from '@cooking-assistant/core';
import { useCallback } from 'preact/hooks';
import { getDrafts } from '../api/assistant.ts';
import { useProposals, type Proposals } from '../assistant/use-proposals.ts';
import { useWork, type WorkInHand } from '../assistant/use-work.ts';
import type { LinkRowProps } from '../components/rows.tsx';
import { count } from '../format/words.ts';
import { useLoaded, type Loading } from '../loading/use-loaded.ts';
import { ROUTES, withQuery } from '../routes.ts';
import { useServices } from '../services.ts';

export interface DraftsPage {
  loading: Loading<LinkRowProps[]>;
  proposals: Proposals;
  /** What is still being made, and what could not be. */
  work: WorkInHand;
}

export const toDraftRow = ({ id, summary, flags }: DraftSummary): LinkRowProps => ({
  href: withQuery(ROUTES.drafts, { id }),
  title: summary,
  detail: flags.length === 0 ? 'Ready to check' : `${count(flags.length, 'thing')} to look at`,
});

/** Everything waiting for a yes or a no, wherever it came from. */
export function useDraftsPage(): DraftsPage {
  const { api } = useServices();
  const load = useCallback(async () => (await getDrafts(api)).map(toDraftRow), [api]);
  const loading = useLoaded(load);
  const proposals = useProposals({});
  const { reload } = loading;
  const reloadProposals = proposals.loading.reload;
  /** Something has just been made, so it is now among the drafts or the proposed changes. */
  const showNew = useCallback(() => {
    reload();
    reloadProposals();
  }, [reload, reloadProposals]);
  return { loading, proposals, work: useWork(showNew) };
}
