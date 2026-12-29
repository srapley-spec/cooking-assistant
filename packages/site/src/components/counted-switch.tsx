import type { ComponentChildren } from 'preact';
import './counted-switch.css';

export interface Choice<Id extends string = string> {
  id: Id;
  label: string;
  icon?: ComponentChildren;
  /** How many there are of it, such as "4 recipes". Only the number is drawn. */
  count: { number: number; of: string };
}

interface CountedSwitchProps<Id extends string> {
  label: string;
  choices: readonly Choice<Id>[];
  selected: Id;
  onSelect: (id: Id) => void;
}

/** One joined switch, for the main choice on a screen, with how many each would show. Rows of chips are for the rest. */
export function CountedSwitch<Id extends string>({
  label,
  choices,
  selected,
  onSelect,
}: CountedSwitchProps<Id>) {
  return (
    <fieldset>
      <legend class="visually-hidden">{label}</legend>
      <div class="counted-switch">
        {choices.map(({ id, label: name, icon, count }) => (
          <button
            key={id}
            type="button"
            class="counted-switch__one"
            aria-pressed={id === selected}
            onClick={() => onSelect(id)}
          >
            <span class="counted-switch__name">
              {icon}
              {name}
            </span>{' '}
            <span class="counted-switch__count">
              {count.number}
              <span class="visually-hidden"> {count.of}</span>
            </span>
          </button>
        ))}
      </div>
    </fieldset>
  );
}
