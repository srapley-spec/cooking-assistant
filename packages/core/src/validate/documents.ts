/** Validators for everything that is stored, other than a recipe. */
import alerts from '../../../../schemas/alerts.schema.json' with { type: 'json' };
import categories from '../../../../schemas/categories.schema.json' with { type: 'json' };
import coming from '../../../../schemas/coming.schema.json' with { type: 'json' };
import cook from '../../../../schemas/cook.schema.json' with { type: 'json' };
import cupboard from '../../../../schemas/cupboard.schema.json' with { type: 'json' };
import foodSafety from '../../../../schemas/food-safety.schema.json' with { type: 'json' };
import household from '../../../../schemas/household.schema.json' with { type: 'json' };
import kitchen from '../../../../schemas/kitchen.schema.json' with { type: 'json' };
import menu from '../../../../schemas/menu.schema.json' with { type: 'json' };
import pictures from '../../../../schemas/pictures.schema.json' with { type: 'json' };
import plan from '../../../../schemas/plan.schema.json' with { type: 'json' };
import { repeated } from '../lookup.ts';
import { checked, type Checked, type Problem } from '../problem.ts';
import type { CookRecord, Household, Kitchen, Menu, Pictures, Plan } from '../types.ts';
import { adaptationProblems } from './adaptations.ts';
import { householdIsClear } from './household-rules.ts';
import {
  choiceProblems,
  coursesAreClear,
  dateProblems,
  recipesExist,
  rowProblems,
} from './plan-rules.ts';
import type { RecipeContext } from './recipe.ts';
import { schemaCheck } from './schema.ts';

type Rule<T> = (document: T, context: RecipeContext) => Problem[];

function validator<T>(schema: unknown, ...rules: Rule<T>[]) {
  const fitsSchema = schemaCheck(schema);
  return (json: unknown, context: RecipeContext = {}): Checked => {
    const shape = fitsSchema(json);
    if (shape.length > 0) return checked(shape);
    return checked(rules.flatMap((rule) => rule(json as T, context)));
  };
}

const namesAreClear: Rule<Kitchen> = ({ equipment }) =>
  repeated(equipment.flatMap(({ id, alsoFor = [] }) => [id, ...alsoFor])).map((id) => ({
    path: 'equipment',
    message: `"${id}" is used more than once`,
  }));

const stepsAreClear: Rule<CookRecord> = ({ steps }) =>
  repeated(steps.map(({ id }) => id)).map((id) => ({
    path: 'steps',
    message: `"${id}" is recorded more than once`,
  }));

const oneEach: Rule<Pictures> = ({ pictures: all }) =>
  repeated(all.map(({ recipe }) => recipe)).map((id) => ({
    path: 'pictures',
    message: `"${id}" has more than one`,
  }));

export const validateMenu = validator<Menu>(menu, coursesAreClear, recipesExist);
export const validatePlan = validator<Plan>(
  plan,
  coursesAreClear,
  recipesExist,
  choiceProblems,
  dateProblems,
  rowProblems,
  adaptationProblems,
);
export const validateKitchen = validator<Kitchen>(kitchen, namesAreClear);
export const validateHousehold = validator<Household>(household, householdIsClear);
export const validateComing = validator(coming);
export const validateCook = validator<CookRecord>(cook, stepsAreClear);
export const validateCategories = validator(categories);
export const validateCupboard = validator(cupboard);
export const validatePictures = validator<Pictures>(pictures, oneEach);
export const validateAlerts = validator(alerts);
export const validateFoodSafety = validator(foodSafety);
