/** Everything that can get into the app, in words, so that any of it can be taken away again. */
import type { WayIn, WaysIn } from '../api/passkeys.ts';
import { formatDay } from '../format/time.ts';
import { readable } from '../format/words.ts';
import type { Option } from '../components/choices.tsx';
import { ROUTES, withQuery } from '../routes.ts';
import { toMe, type Me } from './me.ts';
import { SHARED } from '../household/members.ts';

export interface RemovableRow {
  kind: WayIn;
  id: string;
  title: string;
  detail: string;
  /** On the first press, then its full name, then what the second press says. */
  short: string;
  remove: string;
  sure: string;
}

export interface DevicesView {
  me: Me;
  /** What the person likes and cannot have. Null on a shared device. */
  tastes: string | null;
  passkeys: RemovableRow[];
  /** The device this is on. */
  here: RemovableRow | undefined;
  /** Every other one. */
  devices: RemovableRow[];
  assistants: RemovableRow[];
  thisDevice: string;
  /** False on a shared device, which has no passkey of its own. */
  isOnePersons: boolean;
  needsProof: boolean;
  /** Whether the person has a passkey, though maybe not one on this device. */
  hasPasskey: boolean;
  /** Everyone a new device could be for. */
  invitees: Option[];
}

function hostOf(address: string): string {
  return URL.canParse(address) ? new URL(address).hostname : address;
}

export function toDevicesView(ways: WaysIn): DevicesView {
  const { thisDevice, needsProof } = ways;
  const isOnePersons = ways.person !== SHARED;
  const passkeys = ways.passkeys.map(({ id, person, name, lastUsedAt }): RemovableRow => {
    const title = `${readable(person)}, from ${name}`;
    return {
      ...{ kind: 'passkeys', id, title },
      detail: `Last used ${formatDay(lastUsedAt)}`,
      ...{ short: 'Remove', remove: `Remove ${title}`, sure: 'Yes, remove this passkey' },
    };
  });
  const all = ways.devices.map(({ id, person, name, lastUsedAt }): RemovableRow => {
    const here = id === thisDevice;
    const seen = here ? 'This device' : `Last used ${formatDay(lastUsedAt)}`;
    return {
      ...{ kind: 'devices', id, title: name },
      detail: `${readable(person)} · ${seen}`,
      short: here ? 'Sign out here' : 'Sign out',
      remove: here ? 'Sign out here' : `Sign out ${name}`,
      sure: here ? 'Yes, sign out here' : `Yes, sign out ${name}`,
    };
  });
  const assistants = ways.connectors.map(({ id, person, client, connectedAt }): RemovableRow => {
    const title = hostOf(client);
    return {
      ...{ kind: 'connectors', id, title },
      detail: `${readable(person)} · Connected ${formatDay(connectedAt)}`,
      ...{ short: 'Disconnect', remove: `Disconnect ${title}`, sure: `Yes, disconnect ${title}` },
    };
  });
  return {
    ...{ passkeys, assistants, thisDevice, needsProof, isOnePersons },
    me: toMe(ways.person, ways.face),
    tastes: isOnePersons ? withQuery(ROUTES.people, { id: ways.person }) : null,
    here: all.find(({ id }) => id === thisDevice),
    devices: all.filter(({ id }) => id !== thisDevice),
    hasPasskey: ways.passkeys.some(({ person }) => person === ways.person),
    invitees: ways.people.map((id) => ({
      id,
      label: id === SHARED ? 'A shared screen' : readable(id),
    })),
  };
}
