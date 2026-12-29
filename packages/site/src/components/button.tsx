import type { ComponentChildren } from 'preact';
import { classes } from './classes.ts';
import './button.css';

interface Look {
  children: ComponentChildren;
  kind?: 'primary' | 'secondary' | 'quiet';
  /** Cook screens need bigger targets, for wet or floury hands. */
  cook?: boolean;
  /** Spoken name, when the visible words are not enough on their own. */
  label?: string | undefined;
}

const look = ({ kind = 'secondary', cook }: Look) =>
  classes('button', `button--${kind}`, cook && 'button--cook');

interface ButtonProps extends Look {
  onPress: () => void;
  disabled?: boolean | undefined;
  /**
   * For a button that comes and goes as it is used, such as Next at the last of something: it
   * looks and is announced as disabled, and does nothing, but keeps the keyboard's place.
   */
  unavailable?: boolean;
  /** Set for a button that shows and hides something. */
  expanded?: boolean;
  /** Set for a button that turns something on and off. */
  pressed?: boolean;
}

export function Button(props: ButtonProps) {
  return (
    <button
      type="button"
      class={look(props)}
      onClick={props.unavailable ? undefined : props.onPress}
      disabled={props.disabled}
      aria-disabled={props.unavailable ? 'true' : undefined}
      aria-expanded={props.expanded}
      aria-pressed={props.pressed}
      aria-label={props.label}
    >
      {props.children}
    </button>
  );
}

export function SubmitButton(props: Look & { disabled?: boolean }) {
  return (
    <button type="submit" class={look(props)} disabled={props.disabled}>
      {props.children}
    </button>
  );
}

export function LinkButton(props: Look & { href: string }) {
  return (
    <a class={look(props)} href={props.href} aria-label={props.label}>
      {props.children}
    </a>
  );
}
