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
  /** A box for a day or a clock time, picked the way the device does it. */
  pick?: 'date' | 'time';
}

export function Field({
  label,
  value,
  onInput,
  hideLabel,
  placeholder,
  autocomplete,
  search,
  pick,
}: FieldProps) {
  return (
    <label class="field">
      <span class={hideLabel ? 'visually-hidden' : 'caption'}>{label}</span>
      <input
        type={pick ?? (search ? 'search' : 'text')}
        class="field__input"
        value={value}
        placeholder={placeholder}
        autocomplete={autocomplete}
        onInput={(event) => onInput(event.currentTarget.value)}
      />
    </label>
  );
}
