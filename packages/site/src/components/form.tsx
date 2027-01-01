import type { ComponentChildren } from 'preact';
import { classes } from './classes.ts';
import './form.css';

/** Fields and one submit button, sent with the button or the keyboard. */
export function Form({
  onSubmit,
  children,
  inline,
}: {
  onSubmit: () => void;
  children: ComponentChildren;
  /** One field with its button beside it. */
  inline?: boolean;
}) {
  return (
    <form
      class={classes('form', inline && 'form--inline')}
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      {children}
    </form>
  );
}

/**
 * Fields laid out like a form that the keyboard cannot send. For something that must only happen
 * when its button is pressed, such as turning an oven on.
 */
export function PressOnly({ children }: { children: ComponentChildren }) {
  return <div class="form">{children}</div>;
}
