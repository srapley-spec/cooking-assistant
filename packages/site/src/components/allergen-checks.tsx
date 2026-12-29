import type { Recipe } from '@cooking-assistant/core';
import { toAllergenChecks, type AllergenCheck } from '../recipe/allergen-view.ts';
import { AllergenTags } from './allergen-tags.tsx';
import { Button } from './button.tsx';
import { Caption, Label } from './text.tsx';
import { SureButton } from './sure-button.tsx';

interface OnDeclare {
  onDeclare: (allergen: string, on: boolean) => void;
  disabled?: boolean | undefined;
}

function Declare({ check, onDeclare, disabled }: OnDeclare & { check: AllergenCheck }) {
  const { id, free, isFree, canDeclare } = check;
  if (isFree) {
    return (
      <Button disabled={disabled} onPress={() => onDeclare(id, false)}>
        {`Not checked after all: ${free}`}
      </Button>
    );
  }
  if (!canDeclare) {
    return <Caption>{`If yours is ${free}, change the name of the ingredient to say so.`}</Caption>;
  }
  return (
    <SureButton
      warning="Say so only if you have checked every ingredient, and read the packets. Somebody may rely on it."
      yes={`Yes, it is ${free}`}
      no="Not yet"
      disabled={disabled}
      onSure={() => onDeclare(id, true)}
    >
      {`I’ve checked: it is ${free}`}
    </SureButton>
  );
}

/** Where a person says what one recipe is free of. Nothing else in the app can say it. */
export function AllergenChecks({ recipe, ...on }: OnDeclare & { recipe: Recipe | undefined }) {
  const checks = toAllergenChecks(recipe);
  if (checks.length === 0) return null;
  return (
    <section aria-label="Allergens">
      <Label>Allergens</Label>
      {checks.map((check) => (
        <div key={check.id} class="allergen-tag">
          <AllergenTags allergens={[check]} />
          <Declare check={check} {...on} />
        </div>
      ))}
    </section>
  );
}
