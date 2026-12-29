/** Everything that can get into the app, in words, so that any of it can be taken away again. */
import type { WayIn, WaysIn } from '../api/passkeys.ts';
import { formatDay } from '../format/time.ts';
import { readable } from '../format/words.ts';
import type { Option } from '../components/choices.tsx';
import { SHARED } from '../household/members.ts';

export interface RemovableRow {
  kind: WayIn;
  id: string;
  title: string;
  detail: string;
  /** What the first press says, and the second. */
  remove: string;
  sure: string;
}

export interface DevicesView {
  passkeys: RemovableRow[];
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
  const passkeys = ways.passkeys.map(({ id, person, name, lastUsedAt }): RemovableRow => {
    const title = `${readable(person)}, from ${name}`;
    return {
      ...{ kind: 'passkeys', id, title },
      detail: `Last used ${formatDay(lastUsedAt)}`,
      ...{ remove: `Remove ${title}`, sure: 'Yes, remove this passkey' },
    };
  });
  const devices = ways.devices.map(({ id, person, name, lastUsedAt }): RemovableRow => {
    const here = id === thisDevice;
    const seen = here ? 'This device' : `Last used ${formatDay(lastUsedAt)}`;
    return {
      ...{ kind: 'devices', id, title: name },
      detail: `${readable(person)} · ${seen}`,
      remove: here ? 'Sign out here' : `Sign out ${name}`,
      sure: here ? 'Yes, sign out here' : `Yes, sign out ${name}`,
    };
  });
  const assistants = ways.connectors.map(({ id, person, client, connectedAt }): RemovableRow => {
    const title = hostOf(client);
    return {
      ...{ kind: 'connectors', id, title },
      detail: `${readable(person)} · Connected ${formatDay(connectedAt)}`,
      ...{ remove: `Disconnect ${title}`, sure: `Yes, disconnect ${title}` },
    };
  });
  return {
    ...{ passkeys, devices, assistants, thisDevice, needsProof },
    isOnePersons: ways.person !== SHARED,
    hasPasskey: ways.passkeys.some(({ person }) => person === ways.person),
    invitees: ways.people.map((id) => ({
      id,
      label: id === SHARED ? 'A shared screen' : readable(id),
    })),
  };
}
