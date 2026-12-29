import './cooked-mark.css';

export const cookedText = (cooked: boolean): string => (cooked ? 'Cooked' : 'Not cooked yet');

/** A filled tick, or an open dashed ring. Always beside the words, so neither shape nor colour is alone. */
export function CookedIcon({ cooked }: { cooked: boolean }) {
  return (
    <svg class="cooked-icon" viewBox="0 0 16 16" aria-hidden="true">
      {cooked ? (
        <>
          <circle class="cooked-icon__disc" cx="8" cy="8" r="7.5" />
          <path class="cooked-icon__tick" d="M4.4 8.4l2.4 2.4 4.8-5" />
        </>
      ) : (
        <circle class="cooked-icon__ring" cx="8" cy="8" r="6.4" />
      )}
    </svg>
  );
}

/** Whether anybody here has cooked it, wherever a recipe is listed. */
export function CookedMark({ cooked }: { cooked: boolean }) {
  return (
    <span class={`cooked-mark cooked-mark--${cooked ? 'yes' : 'no'}`}>
      <CookedIcon cooked={cooked} />
      {cookedText(cooked)}
    </span>
  );
}
