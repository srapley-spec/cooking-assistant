import './choices.css';

export interface Option {
  id: string;
  label: string;
}

interface ChipsProps {
  label: string;
  options: Option[];
  isOn: (id: string) => boolean;
  onPress: (id: string) => void;
}

function Chips({ label, options, isOn, onPress }: ChipsProps) {
  return (
    <fieldset class="choices">
      <legend class="label">{label}</legend>
      <div class="choices__row">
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

interface ChoicesProps {
  label: string;
  options: Option[];
  selected: string;
  onSelect: (id: string) => void;
}

/** A row of chips where exactly one is on. */
export function Choices({ label, options, selected, onSelect }: ChoicesProps) {
  const isOn = (id: string) => id === selected;
  return <Chips label={label} options={options} isOn={isOn} onPress={onSelect} />;
}

interface ManyChoicesProps {
  label: string;
  options: string[];
  selected: string[];
  onChange: (selected: string[]) => void;
}

/** A row of chips where any number can be on. */
export function ManyChoices({ label, options, selected, onChange }: ManyChoicesProps) {
  const toggle = (one: string) =>
    onChange(selected.includes(one) ? selected.filter((id) => id !== one) : [...selected, one]);
  return (
    <Chips
      label={label}
      options={options.map((name) => ({ id: name, label: name }))}
      isOn={(id) => selected.includes(id)}
      onPress={toggle}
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
