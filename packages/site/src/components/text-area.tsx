import './field.css';

interface TextAreaProps {
  label: string;
  value: string;
  onInput: (value: string) => void;
  placeholder?: string;
  rows?: number;
}

/** A box for more than one line. The `Field` beside it is for one. */
export function TextArea({ label, value, onInput, placeholder, rows = 3 }: TextAreaProps) {
  return (
    <label class="field">
      <span class="caption">{label}</span>
      <textarea
        class="field__input field__input--tall"
        rows={rows}
        value={value}
        placeholder={placeholder}
        onInput={(event) => onInput(event.currentTarget.value)}
      />
    </label>
  );
}
