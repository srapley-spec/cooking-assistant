import { useState } from 'preact/hooks';
import { addPasskey, type Ask, type LetIn } from '../api/passkeys.ts';
import { SHARED } from '../household/members.ts';
import { asSaid, type ProblemWords } from '../loading/problem-text.ts';
import type { Saving } from '../loading/use-saving.ts';
import { useServices } from '../services.ts';
import { deviceName } from './device-name.ts';
import { usePasskeysHere } from './use-passkeys-here.ts';

export const PASSKEY_PROBLEMS: ProblemWords = {
  unauthorised: 'That passkey does not open this app. Sign in another way.',
  conflict: asSaid,
};

export interface Offer {
  accept: () => void;
  decline: () => void;
}

export interface LettingIn {
  passkeysHere: boolean;
  /** Requests as a device that has no session yet, or as nobody. */
  as: (token: string | null) => Ask;
  /** What to call this device if its person did not say. */
  called: () => Promise<string>;
  /** Offers a passkey to a person who has just been let in, then starts the session. */
  letIn: (who: LetIn) => void;
  /** Whether to add a passkey for next time. Null unless that is being asked. */
  offer: Offer | null;
}

/** The last step of every way in: the code, a number and a link. */
export function useLettingIn(run: Saving['run']): LettingIn {
  const { api, session, platform } = useServices();
  const passkeysHere = usePasskeysHere();
  /** Signed in and kept, and only waiting to hear about a passkey. */
  const [offered, setOffered] = useState<string | null>(null);

  const as =
    (token: string | null): Ask =>
    (method, path, body) =>
      api.askAs(token, method, path, body);
  const addOne = async (token: string) => {
    await addPasskey(as(token), platform.passkeys);
    session.start(token);
  };

  return {
    ...{ passkeysHere, as },
    called: async () => deviceName((await platform.info()).device, navigator.userAgent),
    letIn: ({ token, person }) => {
      if (!passkeysHere || person === SHARED) {
        session.start(token);
        return;
      }
      // An invite is used up by now, so closing the app at the offer must not lose the way in.
      session.keep(token);
      setOffered(token);
    },
    offer:
      offered === null
        ? null
        : {
            accept: () => void run(() => addOne(offered), PASSKEY_PROBLEMS),
            decline: () => session.start(offered),
          },
  };
}
