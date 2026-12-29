import type { ComponentChildren } from 'preact';
import './segments.css';

export interface Segment<Id extends string = string> {
  id: Id;
  label: string;
  icon?: ComponentChildren;
  /** How many there are of it, such as "4 recipes". Only the number is drawn. */
  count: { number: number; of: string };
}

interface SegmentsProps<Id extends string> {
  label: string;
  segments: readonly Segment<Id>[];
  selected: Id;
  onSelect: (id: Id) => void;
}

/** One joined switch, for the main choice on a screen. Rows of chips are for the rest. */
export function Segments<Id extends string>({
  label,
  segments,
  selected,
  onSelect,
}: SegmentsProps<Id>) {
  return (
    <fieldset>
      <legend class="visually-hidden">{label}</legend>
      <div class="segments">
        {segments.map(({ id, label: name, icon, count }) => (
          <button
            key={id}
            type="button"
            class="segment"
            aria-pressed={id === selected}
            onClick={() => onSelect(id)}
          >
            <span class="segment__name">
              {icon}
              {name}
            </span>{' '}
            <span class="segment__count">
              {count.number}
              <span class="visually-hidden"> {count.of}</span>
            </span>
          </button>
        ))}
      </div>
    </fieldset>
  );
}
