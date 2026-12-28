import { classes } from './classes.ts';
import './meal-steps.css';

export interface MealStep {
  name: string;
  /** Null when there is nothing to open yet. */
  href: string | null;
  state: 'done' | 'current' | 'ahead';
}

/** Where a meal has got to. Any step can be opened, in any order. */
export function MealSteps({ steps }: { steps: MealStep[] }) {
  return (
    <nav class="meal-steps" aria-label="Steps for this meal">
      {steps.map(({ name, href, state }) => (
        <a
          key={name}
          class={classes('meal-steps__step', `meal-steps__step--${state}`)}
          href={href ?? undefined}
          aria-current={state === 'current' ? 'step' : undefined}
          aria-disabled={href === null ? 'true' : undefined}
          role={href === null ? 'link' : undefined}
        >
          {state === 'done' && '✓ '}
          {name}
        </a>
      ))}
    </nav>
  );
}
