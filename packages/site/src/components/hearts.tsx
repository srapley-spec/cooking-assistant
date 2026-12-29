import './hearts.css';

export interface HeartView {
  /** The person's id. */
  by: string;
  name: string;
  on: boolean;
}

interface HeartsProps {
  /** What is loved, for a screen reader. */
  of: string;
  hearts: HeartView[];
  toggle: (by: string, on: boolean) => void;
}

/** One heart for each person. A favourite is something with a heart; there are no ratings. */
export function Hearts({ of, hearts, toggle }: HeartsProps) {
  return (
    <div class="hearts" role="group" aria-label={`Hearts for ${of}`}>
      {hearts.map(({ by, name, on }) => (
        <button
          key={by}
          type="button"
          class="heart"
          aria-pressed={on}
          onClick={() => toggle(by, !on)}
        >
          <svg class="heart__shape" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 20.5 4.2 12.9a4.9 4.9 0 0 1 0-7 5 5 0 0 1 7 0l.8.8.8-.8a5 5 0 0 1 7 0 4.9 4.9 0 0 1 0 7Z" />
          </svg>
          {on ? `${name} loves it` : name}
        </button>
      ))}
    </div>
  );
}
