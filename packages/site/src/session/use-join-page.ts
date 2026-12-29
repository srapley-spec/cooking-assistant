import { useState } from 'preact/hooks';
import { acceptInvite } from '../api/invites.ts';
import { asSaid, type ProblemWords } from '../loading/problem-text.ts';
import { useSaving } from '../loading/use-saving.ts';
import { useServices } from '../services.ts';
import { useLettingIn, type Offer } from './use-letting-in.ts';

const PROBLEMS: ProblemWords = { unauthorised: asSaid };

export interface JoinPage {
  /** `already` is a device that is signed in, which must not use up somebody's invite. */
  stage: 'ask' | 'already' | 'no-invite';
  busy: boolean;
  problem: string | null;
  /** Never done by opening the page: an app that previews links would use the invite up. */
  join: () => void;
  offer: Offer | null;
}

export function useJoinPage(): JoinPage {
  const { address, session } = useServices();
  const { saving: busy, problem, run } = useSaving();
  const { as, called, letIn, offer } = useLettingIn(run);
  const [secret] = useState(address.fragment);
  const [already] = useState(session.token.value !== null);
  const join = async () => letIn(await acceptInvite(as(null), secret, await called()));
  return {
    stage: already ? 'already' : secret === '' ? 'no-invite' : 'ask',
    ...{ busy, problem, offer },
    join: () => void run(join, PROBLEMS),
  };
}
