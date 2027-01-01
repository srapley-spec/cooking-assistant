import type { ComponentChildren } from 'preact';
import { Page } from '../components/page.tsx';
import { RecipeDetails } from '../components/recipe-details.tsx';
import type { RecipeViewModel } from '../recipe/recipe-view-model.ts';
import { EquipmentPlace } from './equipment-place.tsx';

interface RecipePageProps {
  recipe: RecipeViewModel;
  /** What a signed-in household can do to it, or the place a script will put that. */
  actions: ComponentChildren;
}

/** One recipe at its own address, complete without any script. */
export function RecipePage({ recipe, actions }: RecipePageProps) {
  return (
    <Page title={recipe.name} label={recipe.kind} current="recipes" wide>
      {actions}
      <RecipeDetails recipe={recipe} equipment={<EquipmentPlace needed={recipe.equipment} />} />
    </Page>
  );
}
