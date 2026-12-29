import type { Option } from './choices.tsx';
import './field.css';

interface SelectProps {
  label: string;
  options: Option[];
  selected: string;
  onSelect: (id: string) => void;
}

/** One of a list too long for a row of chips. */
export function Select({ label, options, selected, onSelect }: SelectProps) {
  return (
    <label class="field">
      <span class="caption">{label}</span>
      <select
        class="field__input"
        value={selected}
        onChange={(event) => onSelect(event.currentTarget.value)}
      >
        {options.map(({ id, label: words }) => (
          <option key={id} value={id}>
            {words}
          </option>
        ))}
      </select>
    </label>
  );
}
