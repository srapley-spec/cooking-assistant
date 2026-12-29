import { useState } from 'preact/hooks';
import { answerWithPasskey, type Ask, type Shown } from '../api/passkeys.ts';
import type { Passkeys } from '../platform/passkeys.ts';
import type { DevicesView } from './devices-view.ts';

/** How somebody shows that this device's person is there, before letting anyone or anything in. */
export interface Showing {
  /** `none` just after signing in, when nothing is asked. */
  by: 'none' | 'passkey' | 'code';
  code: string;
  setCode: (code: string) => void;
  typeInstead: () => void;
  /** False while the code is still to be typed. */
  ready: boolean;
  shown: () => Promise<Shown>;
}

export function useShowing(
  ask: Ask,
  passkeys: Passkeys,
  here: boolean,
  view?: DevicesView,
): Showing {
  const [code, setCode] = useState('');
  const [typing, setTyping] = useState(false);
  const passkey = here && view?.hasPasskey === true && !typing;
  const by = view?.needsProof !== true ? 'none' : passkey ? 'passkey' : 'code';
  const WAYS: Record<Showing['by'], () => Promise<Shown>> = {
    none: () => Promise.resolve({}),
    passkey: async () => ({ proof: await answerWithPasskey(ask, passkeys) }),
    code: () => Promise.resolve({ code: code.trim() }),
  };
  return {
    ...{ by, code, setCode },
    typeInstead: () => setTyping(true),
    ready: by !== 'code' || code.trim() !== '',
    shown: WAYS[by],
  };
}
