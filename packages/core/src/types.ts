/** Names for the shapes in `schemas/`. The shapes themselves are generated, never written here. */
import type { Household, Kitchen, Menu, Plan, Recipe } from './generated/schemas.ts';

export type {
  AlertTimings,
  Categories,
  Choices,
  Coming,
  CookRecord,
  FoodSafety,
  Household,
  Kitchen,
  Menu,
  Plan,
  Recipe,
  Target,
  When,
} from './generated/schemas.ts';

export type Ingredient = Recipe['ingredients'][number];
export type Step = Recipe['steps'][number];
export type StepKind = Step['kind'];
export type Choice = NonNullable<Recipe['choices']>[number];
export type Option = Choice['options'][number];
export type Setting = NonNullable<Step['setting']>;
export type Probe = NonNullable<Step['probes']>[number];
export type Course = Menu['courses'][number];
export type PlannedCourse = Plan['courses'][number];
export type Adaptation = NonNullable<Plan['adaptations']>[number];
export type ExtraRow = NonNullable<Plan['extraRows']>[number];
export type Equipment = Kitchen['equipment'][number];
export type Preference = Household['preferences'][number];
export type Need = Household['needs'][number];
export type Minutes = NonNullable<Step['minutes']>;

/** What a recipe says about who can eat it. Only a person may take away from it. */
export type Declared = Partial<Pick<Recipe, 'contains' | 'diet'>>;

/** Recipes by id. */
export type RecipeMap = Readonly<Record<string, Recipe>>;
