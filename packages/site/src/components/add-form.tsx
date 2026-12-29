import { useState } from 'preact/hooks';
import { SubmitButton } from './button.tsx';
import { Field } from './field.tsx';
import { Form } from './form.tsx';

interface AddFormProps {
  label: string;
  button: string;
  placeholder?: string;
  value?: string;
  disabled: boolean;
  /** Answers whether it was saved. What was typed is kept if it was not. */
  onAdd: (text: string) => Promise<boolean>;
}

/** One box and its button. Emptied once what was typed is saved, unless it began with something. */
export function AddForm({ label, button, value = '', disabled, onAdd, ...box }: AddFormProps) {
  const [text, setText] = useState(value);
  const wanted = text.trim();
  const add = async () => {
    if (wanted !== '' && (await onAdd(wanted))) setText(value === '' ? '' : wanted);
  };
  return (
    <Form onSubmit={() => void add()}>
      <Field label={label} value={text} onInput={setText} {...box} />
      <SubmitButton disabled={disabled || wanted === '' || wanted === value}>{button}</SubmitButton>
    </Form>
  );
}
