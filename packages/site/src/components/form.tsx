import type { ComponentChildren } from 'preact';
import './form.css';

/** Fields and one submit button, sent with the button or the keyboard. */
export function Form({
  onSubmit,
  children,
}: {
  onSubmit: () => void;
  children: ComponentChildren;
}) {
  return (
    <form
      class="form"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      {children}
    </form>
  );
}
