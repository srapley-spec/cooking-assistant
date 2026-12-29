import type { Proposal } from '@cooking-assistant/core';
import { toProposalView, type Proposals } from '../assistant/use-proposals.ts';
import { Notice } from './notice.tsx';
import { ProposalList } from './proposal.tsx';
import { LoadedView } from './loaded-view.tsx';

interface ProposalsFromProps {
  proposals: Proposals;
  empty: string;
  /** Leaves out the ones this returns false for, when a screen shows them in two places. */
  only?: (proposal: Proposal) => boolean;
}

/** The proposals for one screen, loaded and ready to decide. */
export function ProposalsFrom({ proposals, empty, only = () => true }: ProposalsFromProps) {
  const { loading, saving, problem, accept, reject } = proposals;
  return (
    <LoadedView state={loading.state}>
      {(all) => (
        <>
          <Notice>{problem}</Notice>
          <ProposalList
            proposals={all.filter(only).map(toProposalView)}
            empty={empty}
            saving={saving}
            accept={accept}
            reject={reject}
          />
        </>
      )}
    </LoadedView>
  );
}
