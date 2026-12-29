import { useState } from 'preact/hooks';
import { makeInvite, type Invite, type InviteKind } from '../api/invites.ts';
import type { Ask, Shown } from '../api/passkeys.ts';
import { valueOf } from '../platform/index.ts';
import { joinPath } from '../routes.ts';
import { useServices } from '../services.ts';

const SHARE_TITLE = 'Join our recipes';

export interface Made extends Invite {
  kind: InviteKind;
  person: string;
}

export interface Inviting {
  person: string | null;
  choose: (person: string) => void;
  invite: (kind: InviteKind) => void;
  /** The latest invite, to pass on. */
  made: Made | null;
  /** Sends the link with whatever app the person picks. */
  send: () => void;
  /** The link is on the clipboard, because this device cannot offer other apps. */
  copied: boolean;
}

type Change = (work: () => Promise<void>) => Promise<boolean>;

export function useInviting(ask: Ask, change: Change, shown: () => Promise<Shown>): Inviting {
  const { address, platform } = useServices();
  const [person, setPerson] = useState<string | null>(null);
  const [made, setMade] = useState<Made | null>(null);
  const [copied, setCopied] = useState(false);

  const invite = async (kind: InviteKind) => {
    if (person === null) return;
    setMade(null);
    setCopied(false);
    setMade({ ...(await makeInvite(ask, person, kind, await shown())), kind, person });
  };
  const send = async ({ secret }: Made) => {
    const link = address.full(joinPath(secret));
    setCopied(valueOf(await platform.share(SHARE_TITLE, link)).copied);
  };
  return {
    ...{ person, made, copied },
    choose: (next) => {
      setPerson(next);
      setMade(null);
    },
    invite: (kind) => void change(() => invite(kind)),
    send: () => {
      if (made) void change(() => send(made));
    },
  };
}
