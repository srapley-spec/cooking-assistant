/** The invented data, typed, for any test that needs a recipe, a meal or a kitchen. */
import type {
  AlertTimings,
  Categories,
  CookRecord,
  Cupboard,
  FoodSafety,
  Kitchen,
  Menu,
  Plan,
  Recipe,
  RecipeMap,
} from '@cooking-assistant/core';
import alertsJson from './alerts/example-alerts.json' with { type: 'json' };
import categoriesJson from './categories/example-categories.json' with { type: 'json' };
import cookJson from './cooks/example-lunch-cook.json' with { type: 'json' };
import cupboardJson from './cupboard/example-cupboard.json' with { type: 'json' };
import foodSafetyJson from './food-safety/example-food-safety.json' with { type: 'json' };
import kitchenJson from './kitchens/example-kitchen.json' with { type: 'json' };
import menuJson from './menus/example-lunch.json' with { type: 'json' };
import planJson from './plans/example-lunch-plan.json' with { type: 'json' };
import puddings from './recipes/example-batch-puddings.json' with { type: 'json' };
import butter from './recipes/example-butter.json' with { type: 'json' };
import roast from './recipes/example-roast.json' with { type: 'json' };
import soup from './recipes/example-soup.json' with { type: 'json' };
import carrots from './recipes/example-steamed-carrots.json' with { type: 'json' };
import vegetables from './recipes/example-steamed-veg.json' with { type: 'json' };

export const recipes: RecipeMap = Object.fromEntries(
  ([puddings, butter, roast, soup, carrots, vegetables] as Recipe[]).map((recipe) => [
    recipe.id,
    recipe,
  ]),
);
/** The recipes that a test names. The roast is made with the butter. */
export const recipeIds = { soup: soup.id, roast: roast.id, butter: butter.id };
export const menu = menuJson as Menu;
export const plan = planJson as Plan;
export const kitchen = kitchenJson as Kitchen;
export const cook = cookJson as CookRecord;
export const categories = categoriesJson as Categories;
export const cupboard = cupboardJson as Cupboard;
export const alerts = alertsJson as AlertTimings;
export const foodSafety = foodSafetyJson as FoodSafety;
