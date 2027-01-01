import { lookup } from '../lookup.ts';
import { under, type Failed, type Problem } from '../problem.ts';
import type { FoodSafety, Plan, PlannedCourse, Recipe, RecipeMap } from '../types.ts';
import { validatePlan } from '../validate/documents.ts';
import { validateRecipe } from '../validate/recipe.ts';
import { adaptRecipes } from './adapt.ts';
import { chooseOptions, type Selection } from './choose.ts';
import { serveTo, type ServedRecipe } from './eaters.ts';
import { noticesFor, type Notice } from './notices.ts';
import { asWritten, flatten, resolveRecipe, type ResolvedRecipe } from './resolve.ts';

interface ResolvedDish {
  course: PlannedCourse;
  resolved: ResolvedRecipe;
}

export interface Dish extends ResolvedDish {
  resolved: ServedRecipe;
}

/** A plan with its recipes adapted, checked and filled in. Everything else is worked out from it. */
export interface Meal {
  plan: Plan;
  /** Without any that nobody is having. */
  dishes: Dish[];
  /** By recipe id. A recipe used twice is made the same way both times. */
  selections: Readonly<Record<string, Selection>>;
  notices: Notice[];
}

export interface MealOptions {
  foodSafety?: FoodSafety | undefined;
}

export type PreparedMeal = { ok: true; meal: Meal } | Failed;

/** Every recipe the dishes are made of, once each. */
function recipesUsed(dishes: ResolvedDish[]): Recipe[] {
  const all = dishes.flatMap(({ resolved }) => flatten(resolved)).map(({ recipe }) => recipe);
  return [...new Map(all.map((recipe) => [recipe.id, recipe])).values()];
}

/** Checks every recipe the dishes use, in the form this meal uses it. */
function recipeProblems(dishes: ResolvedDish[], { foodSafety }: MealOptions): Problem[] {
  const used = recipesUsed(dishes);
  const recipes = Object.fromEntries(used.map((recipe) => [recipe.id, recipe]));
  return used.flatMap((recipe) =>
    under(`recipes/${recipe.id}`, validateRecipe(recipe, { recipes, foodSafety }).errors),
  );
}

/** What was chosen for each recipe, who has it as a result, and what to say about it. */
function serve(plan: Plan, dishes: ResolvedDish[], written: RecipeMap): Omit<Meal, 'plan'> {
  const used = recipesUsed(dishes).map((recipe) => ({
    recipe,
    written: asWritten(recipe, written),
    chosen: chooseOptions(recipe, plan.choices, plan.headCount),
  }));
  const selections = Object.fromEntries(
    used.map(({ recipe, chosen }) => [recipe.id, chosen.selection]),
  );
  const everyone = { headCount: plan.headCount, wanted: plan.headCount };
  const served = dishes.flatMap(({ course, resolved }) => {
    const asked = lookup(plan.amounts ?? {}, resolved.recipe.id);
    const dish = serveTo(resolved, { selections, written }, { ...everyone, asked });
    return dish.map((one) => ({ course, resolved: one }));
  });
  const uses = served.flatMap(({ resolved }) => flatten(resolved));
  const usesOf = ({ id }: Recipe) => uses.filter(({ recipe }) => recipe.id === id);
  const notices = noticesFor(used.map((one) => ({ ...one, uses: usesOf(one.recipe) })));
  return { dishes: served, selections, notices };
}

type DishesFound = { ok: true; dishes: ResolvedDish[] } | Failed;

function dishesOf(plan: Plan, written: RecipeMap): DishesFound {
  const { recipes } = adaptRecipes(written, plan.adaptations ?? []);
  const dishes: ResolvedDish[] = [];
  for (const course of plan.courses) {
    for (const id of course.dishes) {
      const resolution = resolveRecipe(id, recipes);
      if (!resolution.ok) return resolution;
      dishes.push({ course, resolved: resolution.resolved });
    }
  }
  return { ok: true, dishes };
}

/**
 * The meal without checking that it is safe to cook or can be saved. Only for showing amounts: a
 * screen has no food-safety table, and whatever it saves is checked by the Worker.
 */
export function uncheckedMeal(plan: Plan, written: RecipeMap): PreparedMeal {
  const found = dishesOf(plan, written);
  return found.ok ? { ok: true, meal: { plan, ...serve(plan, found.dishes, written) } } : found;
}

export function prepareMeal(
  plan: Plan,
  written: RecipeMap,
  options: MealOptions = {},
): PreparedMeal {
  const problems = validatePlan(plan, { ...options, recipes: written }).errors;
  if (problems.length > 0) return { ok: false, errors: problems };
  const found = dishesOf(plan, written);
  if (!found.ok) return found;
  const { dishes } = found;
  const unusable = recipeProblems(dishes, options);
  if (unusable.length > 0) return { ok: false, errors: unusable };
  return { ok: true, meal: { plan, ...serve(plan, dishes, written) } };
}
