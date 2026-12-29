import { useState } from 'preact/hooks';
import { parseNumber } from '../format/parse.ts';
import { SubmitButton } from './button.tsx';
import { Field } from './field.tsx';
import { Form } from './form.tsx';

interface ReadingFormProps {
  label: string;
  /** Answers whether it was saved. What was typed is kept if it was not. */
  onReading: (value: number) => Promise<boolean>;
  disabled?: boolean;
}

/** One temperature, read from a thermometer and typed in. */
export function ReadingForm({ label, onReading, disabled }: ReadingFormProps) {
  const [typed, setTyped] = useState('');
  const value = parseNumber(typed);
  const save = async () => {
    if (value !== null && (await onReading(value))) setTyped('');
  };
  return (
    <Form inline onSubmit={() => void save()}>
      <Field label={label} value={typed} onInput={setTyped} numeric />
      <SubmitButton cook disabled={disabled === true || value === null}>
        Save
      </SubmitButton>
    </Form>
  );
}
