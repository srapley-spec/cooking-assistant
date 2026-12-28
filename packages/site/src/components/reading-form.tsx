import { useState } from 'preact/hooks';
import { parseNumber } from '../format/parse.ts';
import { SubmitButton } from './button.tsx';
import { Field } from './field.tsx';
import { Form } from './form.tsx';

interface ReadingFormProps {
  label: string;
  onReading: (value: number) => void;
  disabled?: boolean;
}

/** One temperature, read from a thermometer and typed in. */
export function ReadingForm({ label, onReading, disabled }: ReadingFormProps) {
  const [typed, setTyped] = useState('');
  const value = parseNumber(typed);
  return (
    <Form
      inline
      onSubmit={() => {
        if (value === null) return;
        onReading(value);
        setTyped('');
      }}
    >
      <Field label={label} value={typed} onInput={setTyped} numeric />
      <SubmitButton cook disabled={disabled === true || value === null}>
        Save
      </SubmitButton>
    </Form>
  );
}
