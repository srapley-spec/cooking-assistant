import { whatIsChecked } from '@cooking-assistant/core';
import { AllergenChecks } from '../../components/allergen-checks.tsx';
import { AddLine } from '../../components/add-line.tsx';
import { Card } from '../../components/card.tsx';
import { Notice } from '../../components/notice.tsx';
import { SureButton } from '../../components/sure-button.tsx';
import { Caption, CardTitle, Label } from '../../components/text.tsx';
import type { ListedOnScreen, ChangePage, OpenRecipe } from '../../change/use-change-page.ts';

interface Wording {
  title: string;
  /** While the recipe has no list, and when the list is empty. */
  unsaid: string;
  none: string;
  add: string;
  warning: (entry: string) => string;
}

const WORDING: Record<ListedOnScreen, Wording> = {
  contains: {
    title: 'It contains',
    unsaid:
      'This recipe does not say. Once you add one thing, the list counts as complete, so add everything somebody might have to avoid.',
    none: 'It says there is nothing to look out for.',
    add: 'Something else it contains, such as nuts',
    warning: (entry) =>
      `Take ${entry} off only once you have checked every ingredient, and the packets.`,
  },
  diet: {
    title: 'It suits',
    unsaid: 'No diet is listed.',
    none: 'No diet is listed.',
    add: 'A diet it suits, such as vegetarian. Check every ingredient first',
    warning: (entry) => `This recipe will no longer be listed as ${entry}.`,
  },
};

interface DeclaredCardProps {
  list: ListedOnScreen;
  entries: string[] | null;
  page: Pick<ChangePage, 'declare' | 'saving'>;
}

function DeclaredCard({ list, entries, page: { declare, saving } }: DeclaredCardProps) {
  const { title, unsaid, none, add, warning } = WORDING[list];
  const listed = entries ?? [];
  return (
    <section aria-label={title}>
      <Label>{title}</Label>
      {listed.length === 0 && <p>{entries ? none : unsaid}</p>}
      {listed.map((entry) => (
        <div key={entry}>
          <p>{entry}</p>
          <SureButton
            warning={warning(entry)}
            yes={`Take off ${entry}`}
            no="Keep it"
            disabled={saving}
            onSure={() => void declare({ list, entry, on: false })}
          >
            {`Take off ${entry}`}
          </SureButton>
        </div>
      ))}
      <AddLine
        label={add}
        action="Add"
        disabled={saving}
        onAdd={(entry) => declare({ list, entry, on: true })}
      />
    </section>
  );
}

/** Allergens and diets. The assistant can add a warning here, and only a person can take one off. */
export function WhoCanEatIt({
  page,
  declared,
  recipe,
}: {
  page: ChangePage;
  recipe: OpenRecipe['recipe'];
  declared: OpenRecipe['declared'];
}) {
  return (
    <Card>
      <CardTitle>Allergies and diets</CardTitle>
      <Caption>Only you can say a recipe is free of something. The assistant cannot.</Caption>
      <Notice>{page.problem}</Notice>
      <AllergenChecks
        recipe={recipe}
        disabled={page.saving}
        onAskHow={page.askHow}
        onDeclare={(entry, on, foods) =>
          void page.declare({
            ...{ list: 'checkedFree', entry, on },
            foods,
            seen: on && recipe ? whatIsChecked(recipe) : undefined,
          })
        }
      />
      <DeclaredCard list="contains" entries={declared.contains} page={page} />
      <DeclaredCard list="diet" entries={declared.diet} page={page} />
    </Card>
  );
}
