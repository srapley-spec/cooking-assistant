import { ROUTES } from '../routes.ts';
import './meal-header.css';
import { MealSteps, type MealStep } from './meal-steps.tsx';
import { Caption, Label } from './text.tsx';

export interface MealHeading {
  steps: MealStep[];
  /** Which meal, such as "Sun 5 Jan · Example lunch". Empty until it is known. */
  title: string;
  /** Which stage this is, and how far the meal has got. */
  where: string;
  /** What to know about this meal before changing or reading it here. */
  note: string | null;
}

/** The screen that lists every meal, which is where a meal is left for. */
const BACK = { href: ROUTES.home, text: 'Home' };

/**
 * What every screen of a meal starts with: the way out, which meal, its stages, and where this is.
 * The parts are not wrapped, because the row can only stay in view inside what holds it.
 */
export function MealHeader({ meal: { steps, title, where, note } }: { meal: MealHeading }) {
  return (
    <>
      <div class="meal-header">
        <a class="text-link meal-header__back" href={BACK.href}>
          <span aria-hidden="true">‹</span> {BACK.text}
        </a>
        {title && <Label>{title}</Label>}
      </div>
      <MealSteps meal={{ steps, note: null }} />
      <div class="meal-header__where">
        <Caption>{where}</Caption>
        {note && <Caption>{note}</Caption>}
      </div>
    </>
  );
}
