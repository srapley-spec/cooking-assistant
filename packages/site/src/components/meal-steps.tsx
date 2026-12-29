import { classes } from './classes.ts';
import './meal-steps.css';
import { Caption } from './text.tsx';

export interface MealStep {
  name: string;
  href: string;
  /** The one being looked at, which says nothing of how far the meal has got. */
  current: boolean;
  progress: 'done' | 'under-way' | 'needs-a-look' | null;
}

const MARKS = {
  done: { sign: '✓', words: 'done' },
  'under-way': { sign: '●', words: 'under way' },
  'needs-a-look': { sign: '!', words: 'needs a look' },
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
  /** Which meal, where there is more than one on the screen. */
  label?: string;
  /** In a card it scrolls away with the rest of it. */
  inCard?: boolean;
}

/** Which stage of a meal this is, and how far the meal has got. Any stage opens, in any order. */
export function MealSteps({
  meal: { steps, note },
  label = 'Steps for this meal',
  inCard,
}: MealStepsProps) {
  return (
    <>
      <nav class={classes('meal-steps', inCard && 'meal-steps--in-card')} aria-label={label}>
        {steps.map((step, index) => (
          <Step key={step.name} {...step} place={index + 1} />
        ))}
      </nav>
      {note && <Caption>{note}</Caption>}
    </>
  );
}
