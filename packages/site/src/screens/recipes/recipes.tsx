import { useState } from 'preact/hooks';
import { AddRecipeLink } from '../../components/add-recipe-link.tsx';
import { Button } from '../../components/button.tsx';
import { Choices } from '../../components/choices.tsx';
import { CookedIcon, cookedText } from '../../components/cooked-mark.tsx';
import { CookedLine } from '../../components/cooked-line.tsx';
import { CountedSwitch } from '../../components/counted-switch.tsx';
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

const COOKED = { all: undefined, cooked: true, notYet: false } as const;
type Kind = keyof typeof COOKED;

interface CookedSwitchProps {
  page: RecipesPage;
  counts: NonNullable<RecipesView['cookedCounts']>;
}

function CookedSwitch({ page, counts }: CookedSwitchProps) {
  const { filters, change } = page;
  const choice = (id: Kind) => {
    const [cooked, number] = [COOKED[id], counts[id]];
    return {
      id,
      label: cooked === undefined ? 'All' : cookedText(cooked),
      icon: cooked !== undefined && <CookedIcon cooked={cooked} />,
      count: { number, of: number === 1 ? 'recipe' : 'recipes' },
    };
  };
  const kinds: Kind[] = ['all', 'cooked', 'notYet'];
  return (
    <CountedSwitch
      label="Cooked or not"
      choices={kinds.map(choice)}
      selected={kinds.find((id) => COOKED[id] === filters.cooked) ?? 'all'}
      onSelect={(id) => change({ cooked: COOKED[id], open: undefined })}
    />
  );
}

interface PageAndView {
  page: RecipesPage;
  view: RecipesView;
}

function RarerRows({ page: { filters, change }, page, view }: PageAndView) {
  return (
    <>
      <Choices
        label="Time of year"
        options={view.seasonOptions}
        selected={filters.timeOfYear ?? ''}
        onSelect={(timeOfYear) => change({ timeOfYear })}
      />
      <AllergenChoices page={page} view={view} />
      <Choices
        label="Show"
        options={VIEWS}
        selected={filters.view}
        onSelect={(chosen) => change({ view: chosen })}
      />
    </>
  );
}

/**
 * The choices fewer people make. While one of them is made they are shown and cannot be put away,
 * so that nothing narrows the recipes from out of sight.
 */
function RarerChoices({ page, view }: PageAndView) {
  const [asked, setAsked] = useState(view.rarerChosen);
  if (view.rarerChosen) return <RarerRows page={page} view={view} />;
  return (
    <>
      <Button expanded={asked} onPress={() => setAsked(!asked)}>
        {asked ? 'Fewer ways to choose' : 'More ways to choose'}
      </Button>
      {asked && <RarerRows page={page} view={view} />}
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
        label="Type of meal"
        oneLine
        options={view.mealOptions}
        selected={filters.typeOfMeal ?? ''}
        onSelect={(typeOfMeal) => change({ typeOfMeal })}
      />
      <RarerChoices page={page} view={view} />
    </>
  );
}

function List({ page, view }: { page: RecipesPage; view: RecipesView }) {
  return (
    <>
      {view.cookedCounts && <CookedSwitch page={page} counts={view.cookedCounts} />}
      <AddRecipeLink />
      <FilterChoices page={page} view={view} />
      {view.menus.map((menu) => (
        <MenuCard key={menu.href} {...menu} />
      ))}
      {view.lists.map((list) => (
        <RowsCard key={list.title} {...list} />
      ))}
      <div role="status">
        {view.isEmpty && <p>{view.empty}</p>}
      </div>
    </>
  );
}

interface OpenRecipeProps {
  recipe: NonNullable<RecipesView['open']>;
  page: RecipesPage;
}

function OpenRecipe({ recipe, page }: OpenRecipeProps) {
  return (
    <>
      <Label>{recipe.kind}</Label>
      <SectionTitle>{recipe.name}</SectionTitle>
      <CookedLine recipe={recipe} on={page.cooked} />
      <RecipeActions recipe={recipe} filing={page.filing} />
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
              <OpenRecipe recipe={view.open} page={page} />
            </>
          ) : (
            <ListAndDetail
              list={<List page={page} view={view} />}
              detail={view.open && <OpenRecipe recipe={view.open} page={page} />}
            />
          )
        )}
      </LoadedView>
    </Page>
  );
}
