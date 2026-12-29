import { useState } from 'preact/hooks';
import type { SignedIn } from '../api/client.ts';
import { addPasskey, signInWithPasskey, type Ask } from '../api/passkeys.ts';
import { SHARED } from '../household/members.ts';
import { asSaid, type ProblemWords } from '../loading/problem-text.ts';
import { useSaving } from '../loading/use-saving.ts';
import type { PlatformInfo } from '../platform/index.ts';
import { useServices } from '../services.ts';
import { usePasskeysHere } from './use-passkeys-here.ts';

const CODE_PROBLEMS: ProblemWords = {
  unauthorised: 'That is not the household code.',
  'rate-limited': 'Too many tries. Wait 15 minutes, then try again.',
};
const PASSKEY_PROBLEMS: ProblemWords = {
  unauthorised: 'That passkey does not open this app. Type the household code instead.',
  conflict: asSaid,
};

/** What to call a device whose person did not say. */
const DEVICE_NAMES: Record<PlatformInfo['device'], string> = {
  phone: 'iPhone',
  pad: 'iPad',
  browser: 'Browser',
};

export interface SignIn {
  code: string;
  setCode: (code: string) => void;
  name: string;
  setName: (name: string) => void;
  ready: boolean;
  busy: boolean;
  problem: string | null;
  submit: () => void;
  /** Signs in with a face or a finger. Null where the device cannot, or the code was asked for. */
  usePasskey: (() => void) | null;
  showCode: () => void;
  /** The names to pick from once the code is accepted; null before that. */
  people: string[] | null;
  pick: (person: string) => void;
  /** Whether to add a passkey for next time. Null unless that is being asked. */
  offer: { accept: () => void; decline: () => void } | null;
}

export function useSignIn(): SignIn {
  const { api, session, platform } = useServices();
  const passkeysHere = usePasskeysHere();
  const { saving: busy, problem, run } = useSaving();
  const [byCode, setByCode] = useState(false);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [accepted, setAccepted] = useState<SignedIn | null>(null);
  /** Signed in, and only waiting to hear about a passkey. */
  const [offered, setOffered] = useState<string | null>(null);

  const as =
    (token: string | null): Ask =>
    (method, path, body) =>
      api.askAs(token, method, path, body);

  const pick = async (person: string) => {
    if (!accepted) return;
    await api.setPerson(person, accepted.token);
    if (passkeysHere && person !== SHARED) setOffered(accepted.token);
    else session.start(accepted.token);
  };
  const withPasskey = async () => {
    const called = name.trim() || DEVICE_NAMES[(await platform.info()).device];
    session.start(await signInWithPasskey(as(null), platform.passkeys, called));
  };
  const addOne = async (token: string) => {
    await addPasskey(as(token), platform.passkeys);
    session.start(token);
  };

  return {
    ...{ code, setCode, name, setName, busy, problem },
    ready: code.trim() !== '' && name.trim() !== '' && !busy,
    submit: () =>
      void run(async () => {
        setAccepted(await api.signIn(code.trim(), name.trim()));
        setCode('');
      }, CODE_PROBLEMS),
    showCode: () => setByCode(true),
    usePasskey: passkeysHere && !byCode ? () => void run(withPasskey, PASSKEY_PROBLEMS) : null,
    people: accepted?.people ?? null,
    pick: (person) => void run(() => pick(person), CODE_PROBLEMS),
    offer:
      offered === null
        ? null
        : {
            accept: () => void run(() => addOne(offered), PASSKEY_PROBLEMS),
            decline: () => session.start(offered),
          },
  };
}
