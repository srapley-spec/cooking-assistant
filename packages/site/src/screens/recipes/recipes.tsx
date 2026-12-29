import { useState } from 'preact/hooks';
import { Card } from '../../components/card.tsx';
import { Carousel } from '../../components/carousel.tsx';
import { Button } from '../../components/button.tsx';
import { AddRecipeLink } from '../../components/add-recipe-link.tsx';
import { Choices } from '../../components/choices.tsx';
import { Field } from '../../components/field.tsx';
import { ListAndDetail } from '../../components/layout.tsx';
import { LoadedView } from '../../components/loaded-view.tsx';
import { MenuCard } from '../../components/menu-card.tsx';
import { Page } from '../../components/page.tsx';
import { RecipeDetails } from '../../components/recipe-details.tsx';
import { RowsCard } from '../../components/rows-card.tsx';
import { Caption, Label, SectionTitle } from '../../components/text.tsx';
import { useDetailFits } from '../../components/use-detail-fits.ts';
import type { CardSlide, RecipesView } from '../../library/recipes-view.ts';
import type { RecipesPage } from '../../library/use-recipes-page.ts';

const VIEWS = [
  { id: 'recipes', label: 'All recipes' },
  { id: 'menus', label: 'By menu' },
  { id: 'dishes', label: 'All dishes' },
  { id: 'parts', label: 'All parts' },
] as const;

const LAYOUTS = [
  { id: 'list', label: 'List' },
  { id: 'cards', label: 'Cards' },
] as const;

/** The choices fewer people make. Shown from the start when one of them is already made. */
function RarerChoices({ page, view }: { page: RecipesPage; view: RecipesView }) {
  const { filters, change } = page;
  const [open, setOpen] = useState(view.rarerChosen);
  return (
    <>
      <Button expanded={open} onPress={() => setOpen(!open)}>
        {open ? 'Fewer ways to choose' : 'More ways to choose'}
      </Button>
      {open && (
        <>
          <Choices
            label="Time of year"
            options={view.seasonOptions}
            selected={filters.timeOfYear ?? ''}
            onSelect={(timeOfYear) => change({ timeOfYear })}
          />
          <Choices
            label="Show"
            options={VIEWS}
            selected={filters.view}
            onSelect={(chosen) => change({ view: chosen })}
          />
        </>
      )}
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
      <Caption>{view.counts}</Caption>
      <AddRecipeLink />
      <FilterChoices page={page} view={view} />
      {/* Last, so that it sits on what it changes: the list here, or the cards after it. */}
      <Choices
        label="Show as"
        options={LAYOUTS}
        selected={page.filters.layout ?? null}
        onSelect={(layout) => page.change({ layout })}
      />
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

function OpenRecipe({ recipe }: { recipe: NonNullable<RecipesView['open']> }) {
  return (
    <>
      <Label>{recipe.kind}</Label>
      <SectionTitle>{recipe.name}</SectionTitle>
      <RecipeDetails recipe={recipe} />
    </>
  );
}

/** One recipe as a card to hold: the same recipe as anywhere else, on a card's ground. */
function RecipeCard({ name, recipe }: CardSlide) {
  return <Card>{recipe ? <OpenRecipe recipe={recipe} /> : <SectionTitle>{name}</SectionTitle>}</Card>;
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
        content: <RecipeCard {...slide} />,
      }))}
    />
  );
}

/** What is beside the choices on an iPad and under them on a phone: the cards, or the recipe open. */
function Shown({ page, view }: { page: RecipesPage; view: RecipesView }) {
  if (view.cards) return <Cards cards={view.cards} page={page} />;
  return view.open && <OpenRecipe recipe={view.open} />;
}

const hasShown = ({ cards, open }: RecipesView): boolean => (cards ?? open) !== null;

/**
 * Every recipe, and the menus they are on. On an iPad the recipe opens beside the list. As cards,
 * the recipes are gone through one at a time: beside the choices on an iPad, under them on a phone.
 */
export function Recipes({ page }: { page: RecipesPage }) {
  const fits = useDetailFits();
  return (
    <Page title="Recipes" current="recipes" wide>
      <LoadedView state={page.view}>
        {(view) => {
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
        }}
      </LoadedView>
    </Page>
  );
}
