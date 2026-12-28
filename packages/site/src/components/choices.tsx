import './choices.css';

export interface Option {
  id: string;
  label: string;
}

interface ChoicesProps<Id extends string> {
  label: string;
  options: readonly { id: Id; label: string }[];
  selected: Id;
  onSelect: (id: Id) => void;
}

/** A row of chips where exactly one is on. */
export function Choices<Id extends string>({
  label,
  options,
  selected,
  onSelect,
}: ChoicesProps<Id>) {
  return (
    <fieldset class="choices">
      <legend class="label">{label}</legend>
      <div class="choices__row">
        {options.map((option) => (
          <button
            key={option.id}
            type="button"
            class="chip"
            aria-pressed={option.id === selected}
            onClick={() => onSelect(option.id)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/** A row of chips where any number can be on. */
export function ManyChoices({
  label,
  options,
  selected,
  onToggle,
}: Omit<ChoicesProps<string>, 'selected' | 'onSelect'> & {
  selected: readonly string[];
  onToggle: (id: string, on: boolean) => void;
}) {
  return (
    <fieldset class="choices">
      <legend class="label">{label}</legend>
      <div class="choices__row">
        {options.map(({ id, label: name }) => {
          const on = selected.includes(id);
          return (
            <button
              key={id}
              type="button"
              class="chip"
              aria-pressed={on}
              onClick={() => onToggle(id, !on)}
            >
              {on ? `✓ ${name}` : name}
            </button>
          );
        })}
      </div>
    </fieldset>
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
