import type { Proposal, ProposalStatus } from '@cooking-assistant/core';
import { useCallback, useState } from 'preact/hooks';
import {
  acceptAsNew,
  acceptTogether,
  decideProposal,
  getProposals,
  type ProposalsAbout,
} from '../api/assistant.ts';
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
  /** Accepts everything still waiting in one save, for changes that belong together. */
  acceptAll: () => void;
  /** Saves them as a new recipe instead, and leaves the one they were asked for on as it is. */
  acceptAsNew: (name: string) => void;
  /** The new recipe last saved that way. */
  added: Added | null;
}

export interface Added {
  id: string;
  name: string;
}

const PROBLEMS: ProblemWords = {
  invalid: 'That change would not be safe, or does not fit, so nothing was changed.',
  conflict: 'This has changed since it was proposed, so nothing was changed. Ask again.',
  offline: 'No answer came back, so it may have been saved. Reload to check before trying again.',
  'not-found': 'That proposal is no longer there.',
};
const TOGETHER: ProblemWords = {
  invalid:
    'Nothing was saved. One of these is not safe, or needs a change that was rejected. Ask again.',
  conflict:
    'Nothing was saved. Either the recipe has changed since, or two of these change the same thing. Reject one, or ask again.',
};
const AS_NEW: ProblemWords = {
  ...TOGETHER,
  conflict:
    'Nothing was saved. Either there is already a recipe with that name, or this one has changed since. Try another name, or ask again.',
};
const DECIDED: Record<Decision, ProposalStatus> = { accept: 'accepted', reject: 'rejected' };

/** Runs `then` where the Worker refused because something has changed since. Still a failure. */
async function ifMoved(work: Promise<void>, then: () => void): Promise<void> {
  try {
    await work;
  } catch (error) {
    if (error instanceof ApiFailure && error.code === 'conflict') then();
    throw error;
  }
}

interface Shown extends ProposalsAbout {
  /** Only changes to this kind of thing. */
  kind?: Proposal['kind'];
}

/** The proposals one screen shows. `onAccepted` runs after one is accepted, to show its effect. */
export function useProposals(
  { plan, cook, recipe, kind }: Shown,
  onAccepted?: (accepted: Proposal[]) => void,
): Proposals {
  const { api } = useServices();
  const load = useCallback(async () => {
    const all = await getProposals(api, { plan, cook, recipe });
    return kind === undefined ? all : all.filter((one) => one.kind === kind);
  }, [api, plan, cook, recipe, kind]);
  const loading = useLoaded(load);
  const { saving, problem, run } = useSaving(undefined, PROBLEMS);

  const [added, setAdded] = useState<Added | null>(null);

  const { state } = loading;
  const shown = state.kind === 'ready' ? state.value : [];
  const mark = (ids: string[], status: ProposalStatus) =>
    loading.change((all) => all.map((one) => (ids.includes(one.id) ? { ...one, status } : one)));

  const decide = (id: string, decision: Decision) =>
    void run(async () => {
      await ifMoved(decideProposal(api, id, decision), () => mark([id], 'out-of-date'));
      mark([id], DECIDED[decision]);
      if (decision === 'accept') onAccepted?.(shown.filter((one) => one.id === id));
    });

  const saveWaiting = (
    save: (ids: string[], agreed: Proposal[]) => Promise<void>,
    words: ProblemWords,
  ) =>
    void run(async () => {
      const agreed = shown.filter(({ status }) => status === 'waiting');
      const ids = agreed.map(({ id }) => id);
      // Which of them has gone out of date is worked out by the Worker.
      await ifMoved(save(ids, agreed), loading.reload);
      mark(ids, 'accepted');
    }, words);

  const acceptAll = () =>
    saveWaiting(async (ids, agreed) => {
      await acceptTogether(api, ids);
      onAccepted?.(agreed);
    }, TOGETHER);

  const saveAsNew = (name: string) => {
    if (recipe === undefined) return;
    saveWaiting(async (ids) => {
      setAdded({ id: await acceptAsNew(api, ids, { recipe, name }), name });
    }, AS_NEW);
  };

  return {
    loading,
    saving,
    problem,
    accept: (id) => decide(id, 'accept'),
    reject: (id) => decide(id, 'reject'),
    acceptAll,
    acceptAsNew: saveAsNew,
    added,
  };
}

/** The contract writes nothing as an empty string; the card needs to know there was nothing. */
export const toProposalView = (proposal: Proposal): ProposalView => {
  const { before, after, by, cautions = [], example = false } = proposal;
  return {
    ...proposal,
    before: before || null,
    after: after || null,
    cautions,
    saidBy: by === undefined ? null : readable(by),
    example,
  };
};
