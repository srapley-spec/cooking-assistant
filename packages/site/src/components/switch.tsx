import './switch.css';

interface SwitchProps {
  label: string;
  on: boolean;
  onChange: (on: boolean) => void;
  disabled?: boolean;
}

/** Something that is either on or off, and says which in words as well as by its look. */
export function Switch({ label, on, onChange, disabled }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      class="switch"
      aria-checked={on}
      disabled={disabled}
      onClick={() => onChange(!on)}
    >
      <span>{label}</span>
      <span class="switch__state" aria-hidden="true">
        {on ? 'On' : 'Off'}
        <span class="switch__track" />
      </span>
    </button>
  );
}
