import type { Recipe } from '@cooking-assistant/core';
import { inWords } from '../format/words.ts';
import { toAllergenChecks, type AllergenCheck } from '../recipe/allergen-view.ts';
import { AllergenTags } from './allergen-tags.tsx';
import { Button } from './button.tsx';
import { Caption, Label } from './text.tsx';
import { SureButton } from './sure-button.tsx';

interface OnDeclare {
  /** `foods` are the ones shown whose names say they have it, and that do not. */
  onDeclare: (allergen: string, on: boolean, foods?: string[]) => void;
  disabled?: boolean | undefined;
  /** Asks the assistant how to make it without one. Only where there is an assistant to ask. */
  onAskHow?: ((free: string) => void) | undefined;
}

type OnDeclareAndCheck = OnDeclare & { check: AllergenCheck };

function Declare({ check, onDeclare, disabled }: OnDeclareAndCheck) {
  const { id, name, free, isFree, canDeclare, named } = check;
  if (isFree) {
    return (
      <Button disabled={disabled} onPress={() => onDeclare(id, false)}>
        {`Not checked after all: ${free}`}
      </Button>
    );
  }
  if (!canDeclare) {
    return (
      <Caption>
        {`What this recipe contains lists ${name}. If that is wrong, take it off that list in the saved recipe first.`}
      </Caption>
    );
  }
  if (named.length > 0) {
    const foods = inWords(named);
    return (
      <SureButton
        warning={`By its name, this has ${name} in it: ${foods}. Say so only if you have read the packets of that and of everything else. If you buy a ${free} kind, put that in its name too, or somebody may buy the usual one.`}
        yes={`Yes, there is no ${name} in: ${foods}`}
        no="Not yet"
        disabled={disabled}
        onSure={() => onDeclare(id, true, named)}
      >
        {`That is wrong: it is ${free}`}
      </SureButton>
    );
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

function AskHow({ check: { canAsk, gap, free }, onAskHow, disabled }: OnDeclareAndCheck) {
  return (
    <>
      {gap && <Caption>{gap}</Caption>}
      {canAsk && onAskHow && (
        <Button disabled={disabled} onPress={() => onAskHow(free)}>
          {`Ask how it can be made ${free}`}
        </Button>
      )}
    </>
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
          <AskHow check={check} {...on} />
          <Declare check={check} {...on} />
        </div>
      ))}
    </section>
  );
}
