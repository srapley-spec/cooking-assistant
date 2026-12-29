import { toProposalView, type Proposals } from '../assistant/use-proposals.ts';
import { Notice } from './notice.tsx';
import { ProposalList } from './proposal.tsx';
import { LoadedView } from './loaded-view.tsx';

interface ProposalsFromProps {
  proposals: Proposals;
  empty: string;
  /** The changes belong together, so one button saves them all. */
  together?: boolean;
}

/** The proposals for one screen, loaded and ready to decide. */
export function ProposalsFrom({ proposals, empty, together }: ProposalsFromProps) {
  const { loading, saving, problem, accept, acceptAll, reject } = proposals;
  return (
    <LoadedView state={loading.state}>
      {(all) => (
        <>
          <Notice>{problem}</Notice>
          <ProposalList
            proposals={all.map(toProposalView)}
            empty={empty}
            saving={saving}
            accept={together ? undefined : accept}
            acceptAll={together ? acceptAll : undefined}
            reject={reject}
          />
        </>
      )}
    </LoadedView>
  );
}
