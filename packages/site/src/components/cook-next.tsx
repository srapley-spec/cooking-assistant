import type { MealCook } from '@cooking-assistant/core';
import { ROUTES, withQuery } from '../routes.ts';
import { Button, LinkButton } from './button.tsx';

interface CookNextProps {
  meal: { cook: MealCook | null; cookHref: string };
  /** What the button says while the meal has still to be started. */
  start: string;
  primary?: boolean;
  disabled: boolean;
  onStart: () => void;
}

/** On to the cook: starts it once, then leads back to it, then to talking it over. */
export function CookNext({ meal, start, primary, disabled, onStart }: CookNextProps) {
  const kind = primary ? 'primary' : 'secondary';
  const { cook, cookHref } = meal;
  if (cook?.state === 'cooking') {
    return (
      <LinkButton kind={kind} href={cookHref}>
        Back to the cook
      </LinkButton>
    );
  }
  if (cook?.state === 'finished') {
    return (
      <LinkButton kind={kind} href={withQuery(ROUTES.debrief, { id: cook.id })}>
        Say how it went
      </LinkButton>
    );
  }
  return (
    <Button kind={kind} disabled={disabled} onPress={onStart}>
      {start}
    </Button>
  );
}
