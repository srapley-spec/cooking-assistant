import { editMenuPath } from '../library/library-text.ts';
import { LinkButton } from './button.tsx';

/** The way in to making a menu, said the same wherever it is offered. */
export function MakeMenuLink() {
  return <LinkButton href={editMenuPath()}>Make a menu</LinkButton>;
}
