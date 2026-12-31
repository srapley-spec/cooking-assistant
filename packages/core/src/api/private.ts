/** What the Worker answers with for the private store (docs/interfaces.md section 2). */
import type { BrokenNeed } from '../people/needs.ts';
import type { Undecided } from '../people/preferences.ts';
import type { BuyingProgress, LineForMeals, SpareFood } from '../shopping/across-meals.ts';
import type { Problem } from '../problem.ts';
import type { ShoppingLine } from '../shopping/shopping-list.ts';
import type { Clash } from '../timeline/clashes.ts';
import type { Timeline } from '../timeline/types.ts';
import type { Marks } from '../live/types.ts';
import type { Coming, Household, Kitchen, Plan, Setting } from '../types.ts';

/** Goes up by one with each save. A save has to name the one it started from. 0: never saved. */
export type Revision = number;

export interface SavedPlan {
  revision: Revision;
  plan: Plan;
  /** Who is coming, or `null` when only a head count was given. */
  coming: Coming | null;
}

/** The answer to saying who is coming. */
export interface CountedSavedPlan extends SavedPlan {
  undecided: Undecided[];
}

export interface SavedHousehold {
  revision: Revision;
  household: Household | null;
}

export interface SavedKitchen {
  revision: Revision;
  kitchen: Kitchen | null;
}

/** What one piece of equipment really did in one step of a meal cooked at home. */
export interface Measured {
  equipment: string;
  setting: Setting;
  /** The day it was cooked. */
  date: string;
  recipe: string;
  step: string;
  /** The heaviest thing in the recipe, if anything in it is weighed. */
  heaviest?: { item: string; kilograms: number };
  plannedMinutes: number;
  minutes: number;
  /**
   * How the start is known: somebody marked the step before it as done, or it is only when the
   * plan said, and then the food may have gone in early or late.
   */
  startedBy: 'person' | 'plan';
  /** What said it was over. A person can be early or late to say so; a probe is not. */
  endedBy: 'probe' | 'person';
  /** What each probe read when it went in and when the step was over. */
  probes: { place: string; target: number; from: number; to: number }[];
}

export interface MeasuredList {
  measured: Measured[];
}

export interface PlanTimeline {
  timeline: Timeline;
  clashes: Clash[];
  needs: BrokenNeed[];
  /** How each piece of equipment on the timeline is written, by its id. */
  equipmentLabels: Record<string, string>;
  /** `generic` when cooking away, or when no kitchen list has been saved yet. */
  kitchen: 'home' | 'generic';
  /** Steps of `timeline.prep` that someone has dealt with. Timed steps are marked on the cook. */
  marks: Marks;
  /** The prep blocks whose timers are running now, by block id. */
  started: Record<string, { cook: string; at: string }>;
}

/** The cook made from a plan. `prep` while only what is done beforehand is running. */
export interface MealCook {
  id: string;
  state: 'prep' | 'cooking' | 'finished';
}

/** A plan as it is listed, with how far its meal has got. */
export interface ListedPlan extends SavedPlan {
  cook: MealCook | null;
}

/** Which meal something belongs to, so that every screen of it can lead to the others. */
export interface MealPlace {
  /** Null for a cook that never had a plan, or whose plan has been deleted. */
  plan: string | null;
  menu: string | null;
  /** Empty when neither the plan nor its menu has a name. */
  name: string;
  /** The day it is eaten. Null with no plan to say. */
  date: string | null;
  cook: MealCook | null;
}

export interface PlannedShoppingLine extends ShoppingLine {
  /** Someone has said it is already in the house. It stays said when the plan is rebuilt. */
  have: boolean;
}

export interface PlanShopping {
  lines: PlannedShoppingLine[];
}

/** One of the meals a list is for. */
export interface MealShopped extends BuyingProgress {
  /** The plan's id. */
  plan: string;
  /** Why its food is not on the list, when a recipe has changed so that the plan no longer works. */
  problems: Problem[];
}

/** One list for several meals. */
export interface MealsShopping {
  meals: MealShopped[];
  lines: LineForMeals[];
  /** Whichever meals were asked for. */
  spare: SpareFood[];
}
