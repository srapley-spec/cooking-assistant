import type { Proposal, ProposalStatus } from '@cooking-assistant/core';
import { useCallback } from 'preact/hooks';
import { decideProposal, getProposals, type ProposalsAbout } from '../api/assistant.ts';
import { ApiFailure } from '../api/client.ts';
import type { ProposalView } from '../components/proposal.tsx';
import { readable } from '../format/words.ts';
import type { ProblemWords } from '../loading/problem-text.ts';
import { useLoaded, type Loading } from '../loading/use-loaded.ts';
import { useSaving } from '../loading/use-saving.ts';
import { useServices } from '../services.ts';

type Decision = 'accept' | 'reject';

export interface Proposals {
  loading: Loading<Proposal[]>;
  saving: boolean;
  problem: string | null;
  accept: (id: string) => void;
  reject: (id: string) => void;
}

const PROBLEMS: ProblemWords = {
  invalid: 'That change would not be safe, or does not fit, so nothing was changed.',
  conflict: 'This has changed since it was proposed, so nothing was changed. Ask again.',
  offline: 'No answer came back, so it may have been saved. Reload to check before trying again.',
  'not-found': 'That proposal is no longer there.',
};
const DECIDED: Record<Decision, ProposalStatus> = { accept: 'accepted', reject: 'rejected' };

interface Shown extends ProposalsAbout {
  /** Only changes to this kind of thing. */
  kind?: Proposal['kind'];
}

/** The proposals one screen shows. `onAccepted` runs after one is accepted, to show its effect. */
export function useProposals({ plan, cook, kind }: Shown, onAccepted?: () => void): Proposals {
  const { api } = useServices();
  const load = useCallback(async () => {
    const all = await getProposals(api, { plan, cook });
    return kind === undefined ? all : all.filter((one) => one.kind === kind);
  }, [api, plan, cook, kind]);
  const loading = useLoaded(load);
  const { saving, problem, run } = useSaving(undefined, PROBLEMS);

  const mark = (id: string, status: ProposalStatus) =>
    loading.change((all) => all.map((one) => (one.id === id ? { ...one, status } : one)));

  const decide = (id: string, decision: Decision) =>
    void run(async () => {
      try {
        await decideProposal(api, id, decision);
      } catch (error) {
        if (error instanceof ApiFailure && error.code === 'conflict') mark(id, 'out-of-date');
        throw error;
      }
      mark(id, DECIDED[decision]);
      if (decision === 'accept') onAccepted?.();
    });

  return {
    loading,
    saving,
    problem,
    accept: (id) => decide(id, 'accept'),
    reject: (id) => decide(id, 'reject'),
  };
}

/** The contract writes nothing as an empty string; the card needs to know there was nothing. */
export const toProposalView = (proposal: Proposal): ProposalView => {
  const { before, after, by, example = false } = proposal;
  return {
    ...proposal,
    before: before || null,
    after: after || null,
    saidBy: by === undefined ? null : readable(by),
    example,
  };
};
