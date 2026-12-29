import { classes } from './classes.ts';
import './meal-steps.css';

export interface MealStep {
  name: string;
  /** Null when there is nothing to open yet. */
  href: string | null;
  state: 'done' | 'current' | 'ahead';
}

function Step({ name, href, state }: MealStep) {
  const look = classes('meal-steps__step', `meal-steps__step--${state}`);
  const words = state === 'done' ? `✓ ${name}` : name;
  if (href === null) return <span class={classes(look, 'meal-steps__step--closed')}>{words}</span>;
  return (
    <a class={look} href={href} aria-current={state === 'current' ? 'step' : undefined}>
      {words}
    </a>
  );
}

/** Where a meal has got to. Any step can be opened, in any order. */
export function MealSteps({ steps }: { steps: MealStep[] }) {
  return (
    <nav class="meal-steps" aria-label="Steps for this meal">
      {steps.map((step) => (
        <Step key={step.name} {...step} />
      ))}
    </nav>
  );
}
