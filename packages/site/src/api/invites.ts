/** Letting in one more device (docs/interfaces.md section 2). */
import type { Ask, LetIn, Shown } from './passkeys.ts';

/** A link to open, or a number to type. */
export type InviteKind = 'link' | 'number';

export interface Invite {
  secret: string;
  expiresAt: string;
}

export const makeInvite = (
  ask: Ask,
  person: string,
  kind: InviteKind,
  shown: Shown,
): Promise<Invite> => ask('POST', '/invites', { person, kind, ...shown });

export const acceptInvite = (ask: Ask, secret: string, name: string): Promise<LetIn> =>
  ask('POST', '/invites/accept', { secret, name });
