import './field.css';
import { useFocus } from './use-focus.ts';

interface TextAreaProps {
  label: string;
  value: string;
  onInput: (value: string) => void;
  placeholder?: string;
  rows?: number;
  /** Starts with the cursor in it. Only for a box the person has just asked for. */
  focus?: boolean;
}

/** A box for more than one line. The `Field` beside it is for one. */
export function TextArea({ label, value, onInput, placeholder, rows = 3, focus }: TextAreaProps) {
  const box = useFocus<HTMLTextAreaElement>(focus);
  return (
    <label class="field">
      <span class="caption">{label}</span>
      <textarea
        ref={box}
        class="field__input field__input--tall"
        rows={rows}
        value={value}
        placeholder={placeholder}
        onInput={(event) => onInput(event.currentTarget.value)}
      />
    </label>
  );
}
