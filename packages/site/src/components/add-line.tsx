import { useState } from 'preact/hooks';
import { SubmitButton } from './button.tsx';
import { Field } from './field.tsx';
import { Form } from './form.tsx';

interface AddLineProps {
  label: string;
  /** The words on the button. */
  action: string;
  /** Answers whether it was kept. If not, the words stay in the box. */
  onAdd: (text: string) => boolean | Promise<boolean>;
  disabled?: boolean;
}

/** One box and a button, for adding a line to a list. The box empties once the line is kept. */
export function AddLine({ label, action, onAdd, disabled }: AddLineProps) {
  const [text, setText] = useState('');
  const words = text.trim();

  async function add(): Promise<void> {
    if (words === '' || disabled) return;
    // Anything typed while it was on its way is a new line.
    if (await onAdd(words)) setText((now) => (now.trim() === words ? '' : now));
  }

  return (
    <Form onSubmit={() => void add()}>
      <Field label={label} value={text} onInput={setText} autocomplete="off" />
      <SubmitButton disabled={words === '' || Boolean(disabled)}>{action}</SubmitButton>
    </Form>
  );
}
