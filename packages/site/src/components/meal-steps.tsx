import { classes } from './classes.ts';
import './meal-steps.css';
import { Caption } from './text.tsx';

export interface MealStep {
  name: string;
  href: string;
  /** The one being looked at, which says nothing of how far the meal has got. */
  current: boolean;
  progress: 'done' | 'under-way' | null;
}

const MARKS = {
  done: { sign: '✓', words: 'done' },
  'under-way': { sign: '●', words: 'under way' },
};

function Step({ name, href, current, progress, place }: MealStep & { place: number }) {
  const mark = progress && MARKS[progress];
  const look = classes(
    'meal-steps__step',
    progress !== null && `meal-steps__step--${progress}`,
    current && 'meal-steps__step--current',
  );
  return (
    <a class={look} href={href} aria-current={current ? 'step' : undefined}>
      <span aria-hidden="true">{mark?.sign ?? place}</span>
      <span>
        {name}
        {mark && <span class="visually-hidden">{` ${mark.words}`}</span>}
      </span>
    </a>
  );
}

interface MealStepsProps {
  meal: {
    steps: MealStep[];
    /** What to know about this meal before changing or reading it here. */
    note: string | null;
  };
}

/** Which stage of a meal this is, and how far the meal has got. Any stage opens, in any order. */
export function MealSteps({ meal: { steps, note } }: MealStepsProps) {
  return (
    <>
      <nav class="meal-steps" aria-label="Steps for this meal">
        {steps.map((step, index) => (
          <Step key={step.name} {...step} place={index + 1} />
        ))}
      </nav>
      {note && <Caption>{note}</Caption>}
    </>
  );
}
