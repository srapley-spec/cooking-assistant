import { useState } from 'preact/hooks';
import { SubmitButton } from './button.tsx';
import { Field } from './field.tsx';
import { Form } from './form.tsx';

interface AddLineProps {
  label: string;
  /** The words on the button. */
  action: string;
  onAdd: (text: string) => void;
  disabled?: boolean;
}

/** One box and a button, for adding a line to a list. The box empties when it is sent. */
export function AddLine({ label, action, onAdd, disabled }: AddLineProps) {
  const [text, setText] = useState('');
  const words = text.trim();
  return (
    <Form
      onSubmit={() => {
        if (words === '' || disabled) return;
        onAdd(words);
        setText('');
      }}
    >
      <Field label={label} value={text} onInput={setText} autocomplete="off" />
      <SubmitButton disabled={words === '' || Boolean(disabled)}>{action}</SubmitButton>
    </Form>
  );
}
