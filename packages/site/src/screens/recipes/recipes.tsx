import { useRef, useState } from 'preact/hooks';
import { Card } from '../../components/card.tsx';
import { Carousel } from '../../components/carousel.tsx';
import { Button } from '../../components/button.tsx';
import { Choices } from '../../components/choices.tsx';
import { ChosenChips } from '../../components/chosen-chips.tsx';
import { CookThis } from '../../components/cook-this.tsx';
import { CookedIcon, cookedText } from '../../components/cooked-mark.tsx';
import { CookedLine } from '../../components/cooked-line.tsx';
import { CountedSwitch } from '../../components/counted-switch.tsx';
import { DishPhoto } from '../../components/dish-photo.tsx';
import { Field } from '../../components/field.tsx';
import { LayoutChoices } from '../../components/layout-choices.tsx';
import { ListAndDetail } from '../../components/layout.tsx';
import { LoadedView } from '../../components/loaded-view.tsx';
import { MakeMenuLink } from '../../components/make-menu-link.tsx';
import { MenuCard } from '../../components/menu-card.tsx';
import { Page } from '../../components/page.tsx';
import { RecipeActions } from '../../components/recipe-actions.tsx';
import { RecipeDetails } from '../../components/recipe-details.tsx';
import { RowsCard } from '../../components/rows-card.tsx';
import { SearchRow } from '../../components/search-row.tsx';
import { Caption, Label, SectionTitle } from '../../components/text.tsx';
import { useDetailFits } from '../../components/use-detail-fits.ts';
import type { CardSlide } from '../../library/cards-view.ts';
import { VIEW_OPTIONS, type Chosen } from '../../library/chosen.ts';
import type { RecipesView } from '../../library/recipes-view.ts';
import type { RecipesPage } from '../../library/use-recipes-page.ts';
import { readAllergenFilter, writeAllergenFilter } from '../../recipe/allergen-view.ts';
import { ROUTES } from '../../routes.ts';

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

/** Everything there is to choose but the search and the type of meal. */
function FilterRows({ page: { filters, change }, page, view }: PageAndView) {
  return (
    <>
      {view.cookedCounts && <CookedSwitch page={page} counts={view.cookedCounts} />}
      <Choices
        label="Time of year"
        options={view.seasonOptions}
        selected={filters.timeOfYear ?? ''}
        onSelect={(timeOfYear) => change({ timeOfYear })}
      />
      <Choices
        label="Allergens"
        options={view.allergenOptions}
        selected={writeAllergenFilter(filters.allergen) ?? ''}
        onSelect={(chosen) => change({ allergen: readAllergenFilter(chosen) })}
      />
      <Choices
        label="Show"
        options={VIEW_OPTIONS}
        selected={filters.view}
        onSelect={(chosen) => change({ view: chosen })}
      />
      {/* Last, so that it sits on what it changes: the list, or the cards. */}
      <LayoutChoices
        label="Show as"
        layout={filters.layout}
        onChoose={(layout) => change({ layout })}
      />
    </>
  );
}

interface AlwaysProps extends PageAndView {
  open: boolean;
  setOpen: (open: boolean) => void;
}

/** What is always in view: the search, the way to the rest, and the type of meal. */
function AlwaysThere({ page: { filters, change }, view, open, setOpen }: AlwaysProps) {
  return (
    <>
      <SearchRow>
        <Field
          label="Search by name, ingredient or source"
          hideLabel
          search
          placeholder="Name, ingredient or source"
          value={filters.text ?? ''}
          onInput={(text) => change({ text })}
        />
        <Button expanded={open} onPress={() => setOpen(!open)}>
          {open ? 'Done' : 'Filter'}
        </Button>
      </SearchRow>
      <Choices
        label="Type of meal"
        hideLabel
        oneLine
        options={view.mealOptions}
        selected={filters.typeOfMeal ?? ''}
        onSelect={(typeOfMeal) => change({ typeOfMeal })}
      />
    </>
  );
}

/**
 * Most choices are behind one button, so that the recipes start near the top. While they are put
 * away, what is chosen there is still said, each with a way out of it, so that nothing narrows the
 * recipes from out of sight.
 */
function FilterChoices({ page, view }: PageAndView) {
  const [open, setOpen] = useState(false);
  const whole = useRef<HTMLDivElement>(null);
  const remove = ({ without }: Chosen) => {
    page.change(without);
    // The chip is about to go, and would take the keyboard's place with it.
    whole.current?.focus();
  };
  return (
    <div class="section" ref={whole} role="group" aria-label="Choose recipes" tabIndex={-1}>
      <AlwaysThere page={page} view={view} open={open} setOpen={setOpen} />
      {open ? (
        <FilterRows page={page} view={view} />
      ) : (
        <ChosenChips label="Chosen under Filter" chosen={view.chosen} onRemove={remove} />
      )}
    </div>
  );
}

/** Menus in full, and the way to make another. */
function Menus({ page: { filters }, view }: PageAndView) {
  return (
    <>
      {filters.view === 'menus' && <MakeMenuLink />}
      {view.menus.map((menu) => (
        <MenuCard key={menu.href} {...menu} />
      ))}
    </>
  );
}

function List({ page, view }: PageAndView) {
  return (
    <>
      <FilterChoices page={page} view={view} />
      {view.leftOut && <Caption>{view.leftOut}</Caption>}
      <Menus page={page} view={view} />
      {view.lists.map((list) => (
        <RowsCard key={list.title} {...list} />
      ))}
      {view.unsaid && <Caption>{view.unsaid}</Caption>}
      <div role="status">{view.isEmpty && <p>{view.empty}</p>}</div>
    </>
  );
}

interface OpenRecipeProps {
  recipe: NonNullable<RecipesView['open']>;
  page: RecipesPage;
  /** On a card among cards, where one name should not push everything further down than another. */
  onCard?: boolean;
}

function OpenRecipe({ recipe, page, onCard }: OpenRecipeProps) {
  return (
    <>
      <Label>{recipe.kind}</Label>
      <SectionTitle clamped={onCard}>{recipe.name}</SectionTitle>
      {page.pictures && (
        <DishPhoto
          dish={recipe}
          look={page.pictures.lookOf(recipe.id)}
          changes={page.pictures.changes}
        />
      )}
      <CookedLine recipe={recipe} on={page.cooked} />
      <CookThis id={recipe.id} catalogue={page.catalogue} />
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
      {recipe ? (
        <OpenRecipe recipe={recipe} page={page} onCard />
      ) : (
        <SectionTitle clamped>{name}</SectionTitle>
      )}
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
function Shown({ page, view }: PageAndView) {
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

function Together({ page, view }: PageAndView) {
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
