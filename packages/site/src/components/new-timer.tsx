import { useState } from 'preact/hooks';
import { parseNumber } from '../format/parse.ts';
import { SubmitButton } from './button.tsx';
import { Field } from './field.tsx';
import { Form } from './form.tsx';

interface NewTimerProps {
  onAdd: (text: string, minutes: number) => void;
  disabled?: boolean;
}

/** A timer says what to do when it ends, so the words come first. */
export function NewTimer({ onAdd, disabled }: NewTimerProps) {
  const [text, setText] = useState('');
  const [typed, setTyped] = useState('');
  const minutes = parseNumber(typed);
  const ready = text.trim() !== '' && minutes !== null && minutes > 0;
  return (
    <Form
      onSubmit={() => {
        if (!ready) return;
        onAdd(text.trim(), minutes);
        setText('');
        setTyped('');
      }}
    >
      <Field label="What to do when it ends" value={text} onInput={setText} />
      <Field label="Minutes from now" value={typed} onInput={setTyped} numeric />
      <SubmitButton cook disabled={disabled === true || !ready}>
        Start the timer
      </SubmitButton>
    </Form>
  );
}
