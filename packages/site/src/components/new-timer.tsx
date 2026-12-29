import { useState } from 'preact/hooks';
import { parseNumber } from '../format/parse.ts';
import { SubmitButton } from './button.tsx';
import { Field } from './field.tsx';
import { Form } from './form.tsx';

interface NewTimerProps {
  /** Answers whether it was saved. What was typed is kept if it was not. */
  onAdd: (text: string, minutes: number) => Promise<boolean>;
  disabled?: boolean;
}

/** A timer says what to do when it ends, so the words come first. */
export function NewTimer({ onAdd, disabled }: NewTimerProps) {
  const [text, setText] = useState('');
  const [typed, setTyped] = useState('');
  const minutes = parseNumber(typed);
  const ready = text.trim() !== '' && minutes !== null && minutes > 0;
  const add = async () => {
    if (!ready || !(await onAdd(text.trim(), minutes))) return;
    setText('');
    setTyped('');
  };
  return (
    <Form onSubmit={() => void add()}>
      <Field label="What to do when it ends" value={text} onInput={setText} />
      <Field label="Minutes from now" value={typed} onInput={setTyped} numeric />
      <SubmitButton cook disabled={disabled === true || !ready}>
        Start the timer
      </SubmitButton>
    </Form>
  );
}
