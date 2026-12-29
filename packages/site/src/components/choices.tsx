import './choices.css';
import { classes } from './classes.ts';

export interface Option<Id extends string = string> {
  id: Id;
  label: string;
}

interface ChipsProps<Id extends string> {
  label: string;
  oneLine?: boolean | undefined;
  options: readonly Option<Id>[];
  isOn: (id: Id) => boolean;
  onPress: (id: Id) => void;
}

function Chips<Id extends string>({ label, oneLine, options, isOn, onPress }: ChipsProps<Id>) {
  return (
    <fieldset class="choices">
      <legend class="label">{label}</legend>
      <div class={classes('choices__row', oneLine && 'choices__row--one-line')}>
        {options.map((option) => (
          <button
            key={option.id}
            type="button"
            class="chip"
            aria-pressed={isOn(option.id)}
            onClick={() => onPress(option.id)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

interface ChoicesProps<Id extends string> {
  label: string;
  options: readonly Option<Id>[];
  /** Nothing is on while this is none of them. */
  selected: Id | null;
  onSelect: (id: Id) => void;
  /** Scrolls sideways instead of wrapping, where what is below matters more. */
  oneLine?: boolean;
}

/** A row of chips where at most one is on. */
export function Choices<Id extends string>({
  label,
  options,
  selected,
  onSelect,
  oneLine,
}: ChoicesProps<Id>) {
  const isOn = (id: Id) => id === selected;
  return <Chips label={label} oneLine={oneLine} options={options} isOn={isOn} onPress={onSelect} />;
}

interface ManyChoicesProps extends Omit<ChoicesProps<string>, 'selected' | 'onSelect'> {
  selected: readonly string[];
  onToggle: (id: string, on: boolean) => void;
}

/** A row of chips where any number can be on. */
export function ManyChoices({ label, options, selected, onToggle }: ManyChoicesProps) {
  const isOn = (id: string) => selected.includes(id);
  return (
    <Chips
      label={label}
      options={options.map(({ id, label: name }) => ({ id, label: isOn(id) ? `✓ ${name}` : name }))}
      isOn={isOn}
      onPress={(id) => onToggle(id, !isOn(id))}
    />
  );
}

/** The same chips as links, for going somewhere instead of choosing here. */
export function ChipLinks({
  label,
  links,
}: {
  label: string;
  links: { href: string; label: string }[];
}) {
  return (
    <nav class="choices" aria-label={label}>
      <p class="label">{label}</p>
      <div class="choices__row">
        {links.map((link) => (
          <a key={link.href} class="chip" href={link.href}>
            {link.label}
          </a>
        ))}
      </div>
    </nav>
  );
}
