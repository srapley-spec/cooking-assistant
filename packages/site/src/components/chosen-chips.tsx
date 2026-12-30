import './choices.css';

interface ChosenChipsProps<One extends { label: string }> {
  /** What they are, such as "Showing only". */
  label: string;
  chosen: readonly One[];
  onRemove: (one: One) => void;
}

/** What has been chosen, each with a cross to take it away. With nothing chosen, it is not drawn. */
export function ChosenChips<One extends { label: string }>({
  label,
  chosen,
  onRemove,
}: ChosenChipsProps<One>) {
  if (chosen.length === 0) return null;
  return (
    <div class="choices__row" role="group" aria-label={label}>
      {chosen.map((one) => (
        <button
          key={one.label}
          type="button"
          class="chip"
          aria-label={`${one.label}: remove`}
          onClick={() => onRemove(one)}
        >
          {one.label}
          <span class="chip__cross" aria-hidden="true">
            ×
          </span>
        </button>
      ))}
    </div>
  );
}
