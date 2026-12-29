import type { Face } from '@cooking-assistant/core';
import pictures from 'virtual:faces';
import type { Me } from '../session/me.ts';
import './avatar.css';
import { classes } from './classes.ts';

/** One of the faces from the app's icon. Always beside words, or inside a link that has a name. */
export function FacePicture({ face }: { face: Face }) {
  return <img class="face" src={pictures[face]} alt="" />;
}

/** Nobody in particular: a head and shoulders. */
function Anyone() {
  return (
    <svg class="avatar__anyone" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="8.5" r="4" />
      <path d="M4.5 20.5a7.5 7.5 0 0 1 15 0" />
    </svg>
  );
}

/** A round picture of who is signed in: their face, their initial, or nobody in particular. */
export function Avatar({ me, large }: { me: Pick<Me, 'face' | 'initial'>; large?: boolean }) {
  return (
    <span class={classes('avatar', large && 'avatar--large')} aria-hidden="true">
      {me.face ? <FacePicture face={me.face} /> : (me.initial ?? <Anyone />)}
    </span>
  );
}

const NOBODY = { face: null, initial: null };
const COMING = { face: null, initial: '' };

interface AvatarLinkProps {
  href: string;
  label: string;
  /** Null for nobody, and left out while it is still being fetched. */
  me: Me | null | undefined;
}

/** The picture in the corner of a page, and the way to everything that is that person's own. */
export function AvatarLink({ href, label, me }: AvatarLinkProps) {
  return (
    <a class="avatar-link" href={href} aria-label={label}>
      <Avatar me={me === undefined ? COMING : (me ?? NOBODY)} />
    </a>
  );
}
