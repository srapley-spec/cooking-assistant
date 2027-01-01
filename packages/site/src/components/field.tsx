import './field.css';
import { useFocus } from './use-focus.ts';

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
  /** Brings up the number keys. */
  numeric?: boolean;
  /** The most letters it takes. */
  maxLength?: number | undefined;
  /** For a web address: brings up a keyboard with a slash and a full stop. */
  web?: boolean;
  /** Starts with the cursor in it. Only for a box the person has just asked for. */
  focus?: boolean;
}

type BoxType = 'text' | 'search' | 'date' | 'time';

/** The types of input take different attributes, so each is named to the checker by itself. */
const BOXES = {
  text: { type: 'text' },
  search: { type: 'search' },
  date: { type: 'date' },
  time: { type: 'time' },
} as const satisfies Record<BoxType, { type: BoxType }>;

export function Field({
  label,
  value,
  onInput,
  hideLabel,
  placeholder,
  autocomplete,
  search,
  pick,
  numeric,
  maxLength,
  web,
  focus,
}: FieldProps) {
  const box = useFocus<HTMLInputElement>(focus);
  return (
    <label class="field">
      <span class={hideLabel ? 'visually-hidden' : 'caption'}>{label}</span>
      <input
        ref={box}
        {...BOXES[pick ?? (search ? 'search' : 'text')]}
        class="field__input"
        inputMode={numeric ? 'decimal' : web ? 'url' : undefined}
        value={value}
        maxLength={maxLength}
        placeholder={placeholder}
        autocomplete={autocomplete}
        onInput={(event) => onInput(event.currentTarget.value)}
      />
    </label>
  );
}
