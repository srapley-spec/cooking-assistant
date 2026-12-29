import type { Passkeys } from '../../site/src/platform/passkeys.ts';
import { failed } from '../../site/src/platform/types.ts';

const none = () => Promise.resolve(failed<object>('unavailable', 'The preview has no passkeys.'));

export const noPasskeys: Passkeys = {
  available: () => Promise.resolve(false),
  create: none,
  use: none,
};
