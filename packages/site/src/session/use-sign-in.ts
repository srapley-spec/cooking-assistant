import { useState } from 'preact/hooks';
import type { SignedIn } from '../api/client.ts';
import { acceptInvite } from '../api/invites.ts';
import { signInWithPasskey } from '../api/passkeys.ts';
import { asSaid, type ProblemWords } from '../loading/problem-text.ts';
import { useSaving } from '../loading/use-saving.ts';
import { useServices } from '../services.ts';
import { isInviteNumber } from './invite-number.ts';
import { PASSKEY_PROBLEMS, useLettingIn, type Offer } from './use-letting-in.ts';

const LIMITED = { 'rate-limited': 'Too many tries. Wait 15 minutes, then try again.' };
const CODE_PROBLEMS: ProblemWords = { ...LIMITED, unauthorised: 'That is not the household code.' };
const NUMBER_PROBLEMS: ProblemWords = { ...LIMITED, unauthorised: asSaid };

export interface SignIn {
  /** The household code, or a number from a signed-in device. */
  typed: string;
  setTyped: (typed: string) => void;
  name: string;
  setName: (name: string) => void;
  ready: boolean;
  busy: boolean;
  problem: string | null;
  submit: () => void;
  /** Signs in with a face or a finger. Null where the device cannot, or typing was asked for. */
  usePasskey: (() => void) | null;
  typeInstead: () => void;
  /** The names to pick from once the code is accepted; null before that. */
  people: string[] | null;
  pick: (person: string) => void;
  offer: Offer | null;
}

export function useSignIn(): SignIn {
  const { api, session, platform } = useServices();
  const { saving: busy, problem, run } = useSaving();
  const { passkeysHere, as, called, letIn, offer } = useLettingIn(run);
  const [typing, setTyping] = useState(false);
  const [typed, setTyped] = useState('');
  const [name, setName] = useState('');
  const [accepted, setAccepted] = useState<SignedIn | null>(null);

  const withCode = async () => {
    setAccepted(await api.signIn(typed.trim(), name.trim()));
    setTyped('');
  };
  const withNumber = async () => letIn(await acceptInvite(as(null), typed, name.trim()));
  const pick = async (person: string) => {
    if (!accepted) return;
    await api.setPerson(person, accepted.token);
    letIn({ token: accepted.token, person });
  };
  const withPasskey = async () => {
    const { token } = await signInWithPasskey(as(null), platform.passkeys, await called());
    session.start(token);
  };

  return {
    ...{ typed, setTyped, name, setName, busy, problem, offer },
    ready: typed.trim() !== '' && name.trim() !== '' && !busy,
    submit: () =>
      void (isInviteNumber(typed)
        ? run(withNumber, NUMBER_PROBLEMS)
        : run(withCode, CODE_PROBLEMS)),
    typeInstead: () => setTyping(true),
    usePasskey: passkeysHere && !typing ? () => void run(withPasskey, PASSKEY_PROBLEMS) : null,
    people: accepted?.people ?? null,
    pick: (person) => void run(() => pick(person), CODE_PROBLEMS),
  };
}
