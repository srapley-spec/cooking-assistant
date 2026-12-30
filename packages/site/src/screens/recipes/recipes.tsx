import { useState } from 'preact/hooks';
import { Card } from '../../components/card.tsx';
import { Carousel } from '../../components/carousel.tsx';
import { AddRecipeLink } from '../../components/add-recipe-link.tsx';
import { Button } from '../../components/button.tsx';
import { Choices } from '../../components/choices.tsx';
import { CookedIcon, cookedText } from '../../components/cooked-mark.tsx';
import { CookedLine } from '../../components/cooked-line.tsx';
import { CountedSwitch } from '../../components/counted-switch.tsx';
import { DishPhoto } from '../../components/dish-photo.tsx';
import { Field } from '../../components/field.tsx';
import { LayoutChoices } from '../../components/layout-choices.tsx';
import { ListAndDetail } from '../../components/layout.tsx';
import { LoadedView } from '../../components/loaded-view.tsx';
import { MenuCard } from '../../components/menu-card.tsx';
import { Page } from '../../components/page.tsx';
import { RecipeActions } from '../../components/recipe-actions.tsx';
import { RecipeDetails } from '../../components/recipe-details.tsx';
import { RowsCard } from '../../components/rows-card.tsx';
import { Caption, Label, SectionTitle } from '../../components/text.tsx';
import { useDetailFits } from '../../components/use-detail-fits.ts';
import type { CardSlide } from '../../library/cards-view.ts';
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
 * so that nothing narrows the recipes from out of sight. The button stays where it is and says so,
 * so that nothing moves under a finger that has just made a choice.
 */
function RarerChoices({ page, view }: PageAndView) {
  const [asked, setAsked] = useState(view.rarerChosen);
  const open = asked || view.rarerChosen;
  return (
    <>
      <Button expanded={open} unavailable={view.rarerChosen} onPress={() => setAsked(!open)}>
        {open ? 'Fewer ways to choose' : 'More ways to choose'}
      </Button>
      {open && <RarerRows page={page} view={view} />}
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
      {/* Last, so that it sits on what it changes: the list here, or the cards after it. */}
      <LayoutChoices
        label="Show as"
        layout={page.filters.layout}
        onChoose={(layout) => page.change({ layout })}
      />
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
      {page.pictures && (
        <DishPhoto
          dish={recipe}
          look={page.pictures.lookOf(recipe.id)}
          changes={page.pictures.changes}
        />
      )}
      <CookedLine recipe={recipe} on={page.cooked} />
      <RecipeDetails recipe={recipe} />
      {/* After the recipe, so that a card starts with what there is to cook. */}
      <RecipeActions recipe={recipe} filing={page.filing} />
    </>
  );
}

/** One recipe as a card to hold: the same recipe as anywhere else, on a card's ground. */
function RecipeCard({ name, recipe, page }: CardSlide & { page: RecipesPage }) {
  return (
    <Card>
      {recipe ? <OpenRecipe recipe={recipe} page={page} /> : <SectionTitle>{name}</SectionTitle>}
    </Card>
  );
}

interface CardsProps {
  cards: NonNullable<RecipesView['cards']>;
  page: RecipesPage;
}

function Cards({ cards: { slides, current }, page }: CardsProps) {
  if (slides.length === 0) return null;
  return (
    <Carousel
      label="Recipes as cards"
      hint="Swipe a card sideways for the next one."
      arrives={page.cardsArrive}
      current={current}
      onMove={(to) => page.change({ open: slides[to]?.id })}
      slides={slides.map((slide) => ({
        id: slide.id,
        name: slide.name,
        content: <RecipeCard {...slide} page={page} />,
      }))}
    />
  );
}

/** What is beside the choices on an iPad and under them on a phone: the cards, or the recipe open. */
function Shown({ page, view }: { page: RecipesPage; view: RecipesView }) {
  if (view.cards) return <Cards cards={view.cards} page={page} />;
  return view.open && <OpenRecipe recipe={view.open} page={page} />;
}

const hasShown = ({ cards, open }: RecipesView): boolean => (cards ?? open) !== null;

/** A recipe with no page of its own yet, where there is no room beside the list. */
function Alone({ recipe, page }: OpenRecipeProps) {
  return (
    <>
      <a class="text-link" href={ROUTES.recipes}>
        All recipes
      </a>
      <OpenRecipe recipe={recipe} page={page} />
    </>
  );
}

function Together({ page, view }: { page: RecipesPage; view: RecipesView }) {
  const fits = useDetailFits();
  const shown = <Shown page={page} view={view} />;
  return (
    <ListAndDetail
      list={
        <>
          <List page={page} view={view} />
          {!fits && shown}
        </>
      }
      detail={fits && hasShown(view) ? shown : undefined}
    />
  );
}

/**
 * Every recipe, and the menus they are on. On an iPad the recipe opens beside the list. As cards,
 * the recipes are gone through one at a time: beside the choices on an iPad, under them on a phone.
 */
export function Recipes({ page }: { page: RecipesPage }) {
  return (
    <Page title="Recipes" current="recipes" wide>
      <LoadedView state={page.view}>
        {(view) =>
          view.alone && view.open ? (
            <Alone recipe={view.open} page={page} />
          ) : (
            <Together page={page} view={view} />
          )
        }
      </LoadedView>
    </Page>
  );
}
