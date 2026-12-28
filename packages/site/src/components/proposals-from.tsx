import { toProposalView, type Proposals } from '../assistant/use-proposals.ts';
import { Notice } from './notice.tsx';
import { ProposalList } from './proposal.tsx';
import { LoadedView } from './loaded-view.tsx';

interface ProposalsFromProps {
  proposals: Proposals;
  empty: string;
}

/** The proposals for one screen, loaded and ready to decide. */
export function ProposalsFrom({ proposals, empty }: ProposalsFromProps) {
  const { loading, saving, problem, accept, reject } = proposals;
  return (
    <LoadedView state={loading.state}>
      {(all) => (
        <>
          <Notice>{problem}</Notice>
          <ProposalList
            proposals={all.map(toProposalView)}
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
