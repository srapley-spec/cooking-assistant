import './stepper.css';
import { Label } from './text.tsx';

interface StepperProps {
  label: string;
  value: number;
  min: number;
  max: number;
  /** Spoken on the buttons, such as "person". */
  unit: string;
  onChange: (value: number) => void;
}

/** A small number changed one at a time, with targets big enough not to miss. */
export function Stepper({ label, value, min, max, unit, onChange }: StepperProps) {
  return (
    <div class="stepper" role="group" aria-label={label}>
      <Label>{label}</Label>
      <div class="stepper__controls">
        <button
          type="button"
          class="button stepper__button"
          aria-label={`One fewer ${unit}`}
          disabled={value <= min}
          onClick={() => onChange(value - 1)}
        >
          −
        </button>
        <output class="stepper__value">{value}</output>
        <button
          type="button"
          class="button stepper__button"
          aria-label={`One more ${unit}`}
          disabled={value >= max}
          onClick={() => onChange(value + 1)}
        >
          +
        </button>
      </div>
    </div>
  );
}
