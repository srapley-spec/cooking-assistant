/** Names for the shapes in `schemas/`. The shapes themselves are generated, never written here. */
import type { Cupboard, Household, Kitchen, Menu, Plan, Recipe } from './generated/schemas.ts';

export type {
  AlertTimings,
  Categories,
  Choices,
  Coming,
  CookRecord,
  Cupboard,
  FoodSafety,
  Household,
  Kitchen,
  Menu,
  PictureCredit,
  Pictures,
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
export type CupboardItem = Cupboard['items'][number];
export type Equipment = Kitchen['equipment'][number];
export type Preference = Household['preferences'][number];
export type Need = Household['needs'][number];
export type Minutes = NonNullable<Step['minutes']>;

/** The lists in which a recipe says who can eat it. */
export type DeclaredList = 'contains' | 'diet' | 'checkedFree';

/** One entry a person puts on one of those lists, or takes off it. */
export interface Declaration {
  list: DeclaredList;
  entry: string;
  on: boolean;
  /** What was on the screen, from `whatIsChecked`. Needed to say a recipe was checked. */
  seen?: string[] | undefined;
  /** Ingredients whose names say they have it, and that the person says do not. */
  foods?: string[] | undefined;
}

/** Recipes by id. */
export type RecipeMap = Readonly<Record<string, Recipe>>;
