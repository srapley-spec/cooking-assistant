import { AddRecipeLink } from '../../components/add-recipe-link.tsx';
import { Choices } from '../../components/choices.tsx';
import { Field } from '../../components/field.tsx';
import { ListAndDetail } from '../../components/layout.tsx';
import { LoadedView } from '../../components/loaded-view.tsx';
import { MenuCard } from '../../components/menu-card.tsx';
import { Page } from '../../components/page.tsx';
import { RecipeActions } from '../../components/recipe-actions.tsx';
import { RecipeDetails } from '../../components/recipe-details.tsx';
import { RowsCard } from '../../components/rows-card.tsx';
import { Caption, Label, SectionTitle } from '../../components/text.tsx';
import type { RecipesView } from '../../library/recipes-view.ts';
import type { RecipesPage } from '../../library/use-recipes-page.ts';
import { readAllergenFilter, writeAllergenFilter } from '../../recipe/allergen-view.ts';
import { ROUTES } from '../../routes.ts';

const VIEWS = [
  { id: 'recipes', label: 'All recipes' },
  { id: 'menus', label: 'By menu' },
  { id: 'dishes', label: 'All dishes' },
  { id: 'parts', label: 'All parts' },
] as const;

function AllergenChoices({ page, view }: { page: RecipesPage; view: RecipesView }) {
  return (
    <>
      <Choices
        label="Allergens"
        options={view.allergenOptions}
        selected={writeAllergenFilter(page.filters.allergen) ?? ''}
        onSelect={(chosen) => page.change({ allergen: readAllergenFilter(chosen) })}
      />
      {view.leftOut && <Caption>{view.leftOut}</Caption>}
    </>
  );
}

function FilterChoices({ page, view }: { page: RecipesPage; view: RecipesView }) {
  const { filters, change } = page;
  return (
    <>
      <Field
        label="Search by name, ingredient or source"
        hideLabel
        search
        placeholder="Name, ingredient or source"
        value={filters.text ?? ''}
        onInput={(text) => change({ text })}
      />
      <Choices
        label="Show"
        options={VIEWS}
        selected={filters.view}
        onSelect={(chosen) => change({ view: chosen })}
      />
      <Choices
        label="Type of meal"
        options={view.mealOptions}
        selected={filters.typeOfMeal ?? ''}
        onSelect={(typeOfMeal) => change({ typeOfMeal })}
      />
      <Choices
        label="Time of year"
        options={view.seasonOptions}
        selected={filters.timeOfYear ?? ''}
        onSelect={(timeOfYear) => change({ timeOfYear })}
      />
      <AllergenChoices page={page} view={view} />
    </>
  );
}

function List({ page, view }: { page: RecipesPage; view: RecipesView }) {
  return (
    <>
      <Caption>{view.counts}</Caption>
      <AddRecipeLink />
      <FilterChoices page={page} view={view} />
      {view.menus.map((menu) => (
        <MenuCard key={menu.href} {...menu} />
      ))}
      {view.lists.map((list) => (
        <RowsCard key={list.title} {...list} />
      ))}
      <div role="status">
        {view.isEmpty && <p>Nothing matches. Clear a filter or change the search.</p>}
      </div>
    </>
  );
}

interface OpenRecipeProps {
  recipe: NonNullable<RecipesView['open']>;
  filing: RecipesPage['filing'];
}

function OpenRecipe({ recipe, filing }: OpenRecipeProps) {
  return (
    <>
      <Label>{recipe.kind}</Label>
      <SectionTitle>{recipe.name}</SectionTitle>
      <RecipeActions recipe={recipe} filing={filing} />
      <RecipeDetails recipe={recipe} />
    </>
  );
}

/** Every recipe, and the menus they are on. On an iPad the recipe opens beside the list. */
export function Recipes({ page }: { page: RecipesPage }) {
  return (
    <Page title="Recipes" current="recipes" wide>
      <LoadedView state={page.view}>
        {(view) => (
          view.alone && view.open ? (
            <>
              <a class="text-link" href={ROUTES.recipes}>
                All recipes
              </a>
              <OpenRecipe recipe={view.open} filing={page.filing} />
            </>
          ) : (
            <ListAndDetail
              list={<List page={page} view={view} />}
              detail={view.open && <OpenRecipe recipe={view.open} filing={page.filing} />}
            />
          )
        )}
      </LoadedView>
    </Page>
  );
}
