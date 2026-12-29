import type { MealIdea } from '@cooking-assistant/core';
import { recipePath } from '../routes.ts';
import { count } from '../format/words.ts';
import { Button, LinkButton } from './button.tsx';
import { Card } from './card.tsx';
import { Caption, CardTitle, Label } from './text.tsx';

interface IdeaCardProps {
  idea: MealIdea;
  onWrite: () => void;
  disabled: boolean;
  /** What is known of allergens in the recipe there is for it. */
  allergens: string[];
  /** For an idea from an earlier reply. */
  quiet?: boolean;
}

/** Something to cook. One there is a recipe for opens it; any other can be written. */
export function IdeaCard({ idea, allergens, onWrite, disabled, quiet }: IdeaCardProps) {
  const { name, about, minutes, uses, recipe } = idea;
  const kind = recipe === undefined ? 'Idea' : 'In your recipes';
  return (
    <Card>
      <Label>{`${kind} · ${count(minutes, 'minute')}`}</Label>
      <CardTitle>{name}</CardTitle>
      <p>{about}</p>
      <Caption>{`Uses ${uses.join(', ')}`}</Caption>
      {allergens.length > 0 && <Caption>{allergens.join(' · ')}</Caption>}
      {recipe === undefined ? (
        <Button
          kind={quiet ? 'secondary' : 'primary'}
          onPress={onWrite}
          disabled={disabled}
          label={`Write this recipe: ${name}`}
        >
          Write this recipe
        </Button>
      ) : (
        <LinkButton href={recipePath(recipe)} label={`Open the recipe: ${name}`}>
          Open the recipe
        </LinkButton>
      )}
    </Card>
  );
}
