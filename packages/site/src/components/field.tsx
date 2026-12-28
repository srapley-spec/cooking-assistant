import './field.css';

interface FieldProps {
  label: string;
  value: string;
  onInput: (value: string) => void;
  /** Hidden labels are still spoken; the placeholder then carries the meaning on screen. */
  hideLabel?: boolean;
  placeholder?: string;
  autocomplete?: string;
  /** Brings up a search key on the keyboard and a way to clear the box. */
  search?: boolean;
  /** Brings up the number keys. */
  numeric?: boolean;
}

export function Field({
  label,
  value,
  onInput,
  hideLabel,
  placeholder,
  autocomplete,
  search,
  numeric,
}: FieldProps) {
  return (
    <label class="field">
      <span class={hideLabel ? 'visually-hidden' : 'caption'}>{label}</span>
      <input
        {...(search ? { type: 'search' as const } : { type: 'text' as const })}
        class="field__input"
        inputMode={numeric ? 'decimal' : undefined}
        value={value}
        placeholder={placeholder}
        autocomplete={autocomplete}
        onInput={(event) => onInput(event.currentTarget.value)}
      />
    </label>
  );
}
