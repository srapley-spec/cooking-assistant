/* Generated from schemas/ by `npm run generate:types`. Do not edit. */

export interface Schemas {
  alerts?: AlertTimings;
  categories?: Categories;
  coming?: Coming;
  cook?: CookRecord;
  cupboard?: Cupboard;
  "food-safety"?: FoodSafety;
  household?: Household;
  kitchen?: Kitchen;
  menu?: Menu;
  pictures?: Pictures;
  plan?: Plan;
  recipe?: Recipe;
}
/**
 * Every timing in spec section 4.7, as data.
 */
export interface AlertTimings {
  v: 1;
  /**
   * How long to wait for a device to say it spoke before using the kitchen speaker.
   */
  speakerDelaySeconds: number;
  /**
   * Alerts closer together than this become one sentence.
   */
  mergeWindowSeconds: number;
  /**
   * When the speaker repeats an unconfirmed alert, then stops.
   */
  repeatAfterMinutes: number[];
  /**
   * After a reading that is still short of the target, when to ask someone to check again if no more arrive.
   */
  recheckAfterMinutes: number;
  /**
   * No reading for this long and a home cook behaves as away.
   */
  degradedAfterSeconds: number;
}
/**
 * The two editable lists recipes and menus are browsed by (D32).
 */
export interface Categories {
  v: 1;
  typeOfMeal: string[];
  timeOfYear: {
    name: string;
    /**
     * Month and day it starts, for ideas on Home.
     */
    from?: string;
    /**
     * Month and day it ends. May be earlier than from, for a season over new year.
     */
    to?: string;
  }[];
}
/**
 * Who is coming to one meal. Private, and kept beside the plan rather than in it, because a plan holds head counts only.
 */
export interface Coming {
  /**
   * People and groups. Someone who is listed and also in a listed group is counted once.
   *
   * Items: Lower-case words joined by hyphens.
   */
  ids: string[];
  /**
   * How many more are coming who are in neither list.
   */
  others: number;
}
/**
 * What happened at one cook. Public once a person has seen it (D59), so it carries head counts, never names or the reasons for a change.
 */
export interface CookRecord {
  v: 1;
  /**
   * Lower-case words joined by hyphens.
   */
  id: string;
  name?: string;
  /**
   * Lower-case words joined by hyphens.
   */
  menu?: string;
  /**
   * A calendar date.
   */
  date: string;
  away: boolean;
  /**
   * How many are eating.
   */
  headCount: number;
  choices?: Choices;
  adaptations?: {
    /**
     * Lower-case words joined by hyphens.
     */
    recipe: string;
    /**
     * Where in the recipe: ids or property names joined by slashes. Items with an id are named by it, others by position from 0. Examples: steps/roast/probes/0/target, ingredients/salt.
     */
    path: string;
    /**
     * The value to use at this meal. null removes the item. An object with a new id adds an ingredient or step.
     */
    value: unknown;
  }[];
  /**
   * Recipe id to the commit of the recipe used.
   */
  pins?: {
    [k: string]: string;
  };
  /**
   * @minItems 1
   */
  courses: {
    /**
     * Lower-case words joined by hyphens.
     */
    id: string;
    name: string;
    /**
     * Left out only when a meal was written up afterwards and nobody knows.
     */
    plannedServeAt?: string;
    /**
     * ISO 8601 with an offset.
     */
    servedAt?: string;
  }[];
  steps: {
    /**
     * A step in a plan: the path of recipe ids by which it was reached, then the step id, then the batch number if it is repeated. Example: dish/part/step.2
     */
    id: string;
    text: string;
    status: "done" | "skipped" | "not-confirmed";
    planned?: {
      /**
       * ISO 8601 with an offset.
       */
      start: string;
      /**
       * ISO 8601 with an offset.
       */
      end: string;
    };
    /**
     * Only the times that were recorded.
     */
    actual?: {
      /**
       * ISO 8601 with an offset.
       */
      start?: string;
      /**
       * ISO 8601 with an offset.
       */
      end?: string;
    };
  }[];
  probes?: {
    number: number;
    /**
     * A step in a plan: the path of recipe ids by which it was reached, then the step id, then the batch number if it is repeated. Example: dish/part/step.2
     */
    step: string;
    place: string;
    target?: number;
    readings: {
      /**
       * ISO 8601 with an offset.
       */
      at: string;
      value: number;
    }[];
  }[];
  /**
   * Planned but never recorded. Shown as gaps, never filled in.
   */
  gaps: {
    about?: string;
    text: string;
  }[];
  photos?: {
    /**
     * A file name under photos/.
     */
    file: string;
    target: Target;
    caption?: string;
  }[];
  feedback?: {
    /**
     * Lower-case words joined by hyphens.
     */
    by: string;
    target: Target;
    text: string;
  }[];
  hearts?: {
    /**
     * Lower-case words joined by hyphens.
     */
    by: string;
    target: Target;
  }[];
}
/**
 * By recipe id, then choice id: the option chosen, or a head count per option.
 */
export interface Choices {
  [k: string]: {
    [k: string]:
      | string
      | {
          [k: string]: number;
        };
  };
}
/**
 * What a heart, photo or piece of feedback is about.
 */
export interface Target {
  level: "menu" | "course" | "recipe" | "step";
  /**
   * A menu, course or recipe id, or a planned step id.
   */
  id: string;
}
/**
 * Dry food seen in the cupboard on one day. It says what to look for, never what is left or that it is safe for somebody.
 */
export interface Cupboard {
  v: 1;
  /**
   * The day somebody looked.
   */
  checkedOn: string;
  note?: string;
  items: CupboardItem[];
  /**
   * Things seen whose labels could not be read.
   */
  gaps?: string[];
}
export interface CupboardItem {
  name: string;
  /**
   * What recipes call the same thing.
   *
   * @minItems 1
   */
  alsoCalled?: string[];
  /**
   * The group it is listed in.
   */
  kind: string;
  brand?: string;
  /**
   * The size on the label.
   */
  pack?: string;
  /**
   * Left out when nobody counted.
   */
  count?: number;
  /**
   * A year, a month or a day, as far as it could be read.
   */
  dateOnLid?: string;
  /**
   * The day somebody saw this one, when that is not `checkedOn`.
   */
  seenOn?: string;
  /**
   * What still needs checking. Nothing is matched to it until this is gone.
   */
  unconfirmed?: string;
  note?: string;
}
/**
 * What makes each kind of food safe to eat: a lowest core temperature, or searing it all over first. Sam confirms every value before first use.
 */
export interface FoodSafety {
  v: 1;
  foods: {
    [k: string]: (
      | {
          /**
           * Degrees C. The lowest safe core temperature.
           */
          minimum: number;
        }
      | {
          /**
           * It has no safe minimum: any core temperature will do once the whole outside is seared. Only for a whole cut, never one that is rolled, stuffed or minced.
           */
          sear: true;
        }
    ) & {
      label?: string;
      /**
       * Degrees C. The lowest safe core temperature.
       */
      minimum?: number;
      /**
       * Only with a minimum: how long it has to stay there, or above, to be safe. Left out when reaching the minimum is enough.
       */
      holdMinutes?: number;
      /**
       * It has no safe minimum: any core temperature will do once the whole outside is seared. Only for a whole cut, never one that is rolled, stuffed or minced.
       */
      sear?: true;
      /**
       * Where the rule comes from.
       */
      source: string;
    };
  };
  /**
   * The lowest core temperature for food being kept hot to serve later.
   */
  hotHolding?: {
    /**
     * Degrees C.
     */
    minimum: number;
    /**
     * Where the figure comes from.
     */
    source: string;
  };
}
/**
 * The people who eat together, how they like things, and what they cannot have. Private: held by the Worker, never committed (D40). Every example in this repository is invented.
 */
export interface Household {
  v: 1;
  people: {
    /**
     * Lower-case words joined by hyphens.
     */
    id: string;
    name: string;
    /**
     * Whether they are taken to be eating when nobody is picked. Left out, somebody with a heart is, and anyone else is not. Whoever signs in always is.
     */
    eatsHere?: boolean;
    /**
     * Given to somebody who does not sign in but has a heart of their own on recipes and menus.
     */
    heart?: {
      /**
       * Their picture. Their initial stands in for it until one is chosen.
       */
      face?: "tousled" | "wavy" | "hooded";
    };
  }[];
  groups: {
    /**
     * Never the same as a person's id.
     */
    id: string;
    name: string;
    /**
     * The ids of the people in it who are listed.
     *
     * Items: Lower-case words joined by hyphens.
     */
    members: string[];
    /**
     * How many more are in it who are not listed by name. Default 0.
     */
    others?: number;
  }[];
  preferences: ((
    | {
        /**
         * The kind of choice it is about, as recipes name it, for example vegetable-doneness.
         */
        kind: string;
      }
    | {
        /**
         * One recipe, instead of a kind. It counts before a kind does.
         */
        recipe: string;
      }
  ) & {
    /**
     * Lower-case words joined by hyphens.
     */
    id: string;
    /**
     * A person or a group.
     */
    who: string;
    /**
     * The kind of choice it is about, as recipes name it, for example vegetable-doneness.
     */
    kind?: string;
    /**
     * One recipe, instead of a kind. It counts before a kind does.
     */
    recipe?: string;
    /**
     * The option they like.
     */
    option: string;
    /**
     * Where this came from, in a few words.
     */
    from?: string;
  })[];
  /**
   * Items: A hard rule: flagged on every plan, and no proposal can trade it away.
   */
  needs: ((
    | {
        /**
         * What they cannot have, in the words recipes use under contains.
         *
         * @minItems 1
         */
        avoid: string[];
      }
    | {
        /**
         * What a recipe has to be, in the words recipes use under diet.
         *
         * @minItems 1
         */
        diet: string[];
      }
  ) & {
    /**
     * Lower-case words joined by hyphens.
     */
    id: string;
    /**
     * A person or a group.
     */
    who: string;
    /**
     * How it is written on a screen.
     */
    label: string;
    /**
     * What they cannot have, in the words recipes use under contains.
     *
     * @minItems 1
     */
    avoid?: string[];
    /**
     * What a recipe has to be, in the words recipes use under diet.
     *
     * @minItems 1
     */
    diet?: string[];
  })[];
}
/**
 * What a kitchen has. The home one is private: held by the Worker, never committed (D26). The generic one, for cooking away, is packages/core/src/data/generic-kitchen.json.
 */
export interface Kitchen {
  v: 1;
  name?: string;
  /**
   * How many temperature probes there are.
   */
  probes: number;
  /**
   * What to do when a recipe names equipment that is not listed: flag it (the default), or assume there is one.
   */
  unlisted?: "flag" | "assume-one";
  equipment: {
    /**
     * The short name recipes and timelines use.
     */
    id: string;
    /**
     * How it is written on a screen.
     */
    label?: string;
    /**
     * Other names in recipes that this piece stands in for.
     *
     * Items: Lower-case words joined by hyphens.
     */
    alsoFor?: string[];
    /**
     * How many steps it can hold at once: shelves for an oven, rings for a hob. Default 1.
     */
    capacity?: number;
    /**
     * The settings it has. Omit if unknown.
     */
    modes?: string[];
    /**
     * Private kitchen only.
     */
    model?: string;
    /**
     * How it behaves.
     */
    notes?: string;
  }[];
}
/**
 * A menu: courses in the order they are served, each a list of dishes in display order. Dishes are recipe ids, never copies.
 */
export interface Menu {
  v: 1;
  /**
   * Same as the file name without .json.
   */
  id: string;
  name: string;
  summary?: string;
  typeOfMeal?: string[];
  timeOfYear?: string[];
  /**
   * @minItems 1
   */
  courses: {
    /**
     * Lower-case words joined by hyphens.
     */
    id: string;
    name: string;
    /**
     * Items: Lower-case words joined by hyphens.
     */
    dishes: string[];
  }[];
}
/**
 * Freely licensed pictures shown on recipes until the household has its own photo, with who took each (D444). Each is at pictures/<recipe>.jpg, with a small copy at pictures/<recipe>-small.jpg.
 */
export interface Pictures {
  v: 1;
  pictures: PictureCredit[];
}
export interface PictureCredit {
  /**
   * Lower-case words joined by hyphens.
   */
  recipe: string;
  /**
   * What the photographer called it, where the licence asks for that.
   */
  title?: string;
  author: string;
  /**
   * Only licences that let a cropped copy be published. None that forbids changes or commercial use.
   */
  licence:
    | "Public domain"
    | "CC0 1.0"
    | "CC BY 2.0"
    | "CC BY 2.5"
    | "CC BY 3.0"
    | "CC BY 4.0"
    | "CC BY-SA 2.0"
    | "CC BY-SA 2.5"
    | "CC BY-SA 3.0"
    | "CC BY-SA 4.0";
  /**
   * The page it came from.
   */
  source: string;
}
/**
 * One occasion. Private: held by the Worker, never committed (D47). It says what is different this time; the recipes themselves are not changed. Head counts only, never names.
 */
export interface Plan {
  v: 1;
  /**
   * Lower-case words joined by hyphens.
   */
  id: string;
  name?: string;
  /**
   * The menu this came from. Omit for a meal made up of single dishes.
   */
  menu?: string;
  /**
   * A calendar date.
   */
  date: string;
  kitchen: "home" | "away";
  /**
   * How many are eating.
   */
  headCount: number;
  /**
   * How many people are cooking. Default 2.
   */
  cooks?: number;
  /**
   * @minItems 1
   */
  courses: {
    /**
     * Lower-case words joined by hyphens.
     */
    id: string;
    name: string;
    /**
     * ISO 8601 with an offset.
     */
    serveAt: string;
    /**
     * Only the dishes being made this time.
     *
     * Items: Lower-case words joined by hyphens.
     */
    dishes: string[];
  }[];
  choices?: Choices;
  /**
   * What a person said about how much of a dish to make, by recipe id: enough for the people eating, or what one of its ingredients makes. Everything else in the dish follows. Left out, nobody has been asked.
   */
  amounts?: {
    [k: string]:
      | {
          by: "people";
        }
      | {
          by: "ingredient";
          /**
           * Lower-case words joined by hyphens.
           */
          ingredient: string;
          /**
           * How much of it there is to use.
           */
          quantity: number;
          /**
           * The unit the recipe measured it in when this was said, or none for a count. If the recipe now measures it in another, the answer cannot be followed.
           */
          unit?: string;
        };
  };
  /**
   * Overrides for this meal, applied in order.
   */
  adaptations?: {
    /**
     * Lower-case words joined by hyphens.
     */
    recipe: string;
    /**
     * Where in the recipe: ids or property names joined by slashes. Items with an id are named by it, others by position from 0. Examples: steps/roast/probes/0/target, ingredients/salt.
     */
    path: string;
    /**
     * The value to use at this meal. null removes the item. An object with a new id adds an ingredient or step.
     */
    value: unknown;
    reason: string;
  }[];
  /**
   * Do what the recipes say can be done ahead as early as this, and no earlier than each allows. Omit to do it with the rest of the cooking.
   */
  ahead?: "day-before" | "morning";
  /**
   * Things on the day that belong to no recipe.
   */
  extraRows?: ((
    | {
        /**
         * When it starts.
         */
        at: string;
      }
    | {
        anchor: {
          to: "serve" | "day-before" | "morning";
          /**
           * serve only: which course. Default the last.
           */
          course?: string;
          /**
           * serve only: minutes before serving that it must end. Default 0.
           */
          offsetMinutes?: number;
        };
      }
  ) & {
    /**
     * Lower-case words joined by hyphens.
     */
    id: string;
    text: string;
    /**
     * Default 0.
     */
    minutes?: number;
    /**
     * When it starts.
     */
    at?: string;
    anchor?: {
      to: "serve" | "day-before" | "morning";
      /**
       * serve only: which course. Default the last.
       */
      course?: string;
      /**
       * serve only: minutes before serving that it must end. Default 0.
       */
      offsetMinutes?: number;
    };
  })[];
  /**
   * Recipe id to the commit of the recipe used.
   */
  pins?: {
    [k: string]: string;
  };
}
/**
 * One recipe. A dish and a part are both recipes. Version 1. Hearts, photos and feedback are not stored in the recipe: they live with cooks and in their own files. Rules that JSON Schema cannot express (references between steps, ingredients, choices and parts) are checked by validateRecipe in packages/core.
 */
export interface Recipe {
  v: 1;
  /**
   * Same as the file name without .json.
   */
  id: string;
  name: string;
  summary?: string;
  /**
   * A reference only. The original text is never stored.
   */
  source: {
    title: string;
    publisher?: string;
    /**
     * A web address. No other kind of link is accepted, because it is shown as a link on a public page.
     */
    url?: string;
    /**
     * A calendar date.
     */
    captured?: string;
    note?: string;
  };
  /**
   * Nobody here has cooked it yet. The app keeps this privately and never saves it in a public file, though a file saved before that can still have it. The app sets it on every new recipe, unless the person saving it says they cook it already, and takes it away once it has been cooked. An assistant can do neither.
   */
  untested?: true;
  /**
   * What the quantities as written make. A plan scales from this, unless its amounts are fixed.
   */
  serves: number;
  /**
   * The id of the ingredient the recipe is built around and somebody is most likely to have a certain amount of, such as the bananas in banana bread. It needs a quantity that scales, and no `when`. Left out, or if it names no such ingredient, the first one is taken.
   */
  keyIngredient?: string;
  /**
   * True if its amounts stay as written however many are eating: it is made in one piece or one dish they have to fit, such as a cake, a loaf, a tray bake or a trifle, or somebody asked for it to use a certain amount, such as 5 bananas. False if they can follow the number eating. Left out, a tin that shapes the food, such as a cake tin, means true.
   */
  fixedAmounts?: boolean;
  /**
   * Human-readable summary only. The planner uses step durations.
   */
  time?: {
    [k: string]: string;
  };
  typeOfMeal?: string[];
  timeOfYear?: string[];
  diet?: string[];
  /**
   * Allergens and anything a need could rule out.
   */
  contains?: string[];
  /**
   * Ingredients whose names look as if they have an allergen, which a person says do not have it, having read the packets. Written beside checkedFree, and never by an assistant or an import.
   */
  checkedFoods?: {
    /**
     * Lower-case words joined by hyphens.
     */
    allergen: string;
    /**
     * The ingredient, as the recipe names it.
     */
    food: string;
  }[];
  /**
   * Allergens a person says this recipe is free of, having read the packets, by id in packages/core/src/data/allergens.json. Never written by an assistant or an import: what a source claims goes in diet.
   *
   * Items: Lower-case words joined by hyphens.
   */
  checkedFree?: string[];
  /**
   * How a recipe that contains an allergen could be made without it. Shown as a footnote beside what it contains. It never makes the recipe count as free of the allergen.
   */
  canBeMadeFree?: {
    /**
     * Its id in packages/core/src/data/allergens.json.
     */
    allergen: string;
    /**
     * One for every ingredient that has the allergen.
     *
     * @minItems 1
     */
    swaps: {
      /**
       * The id of one of this recipe's ingredients.
       */
      ingredient: string;
      /**
       * What to use instead, as it would be named in the list of ingredients. Left out when the ingredient is simply left out.
       */
      use?: string;
    }[];
    /**
     * What else to do differently, or how the dish changes. One sentence each.
     */
    notes?: string[];
  }[];
  /**
   * Short generic names, for example main-oven, steamer. Never a make or model.
   */
  equipment?: string[];
  /**
   * Other recipes this one is made of, by id. Never a copy. Order is display order.
   */
  parts?: {
    /**
     * Lower-case words joined by hyphens.
     */
    recipe: string;
    note?: string;
  }[];
  ingredients: {
    /**
     * Lower-case words joined by hyphens.
     */
    id: string;
    group?: string;
    item: string;
    /**
     * Omit when the amount is not a number; use amount.
     */
    quantity?: number;
    /**
     * A real unit only: g, kg, ml, l, tsp, tbsp. Omit for a count.
     */
    unit?: string;
    /**
     * For amounts that are not numbers: to taste, enough to cover.
     */
    amount?: string;
    /**
     * Pack size as bought, for the shopping list: 411g tin.
     */
    pack?: string;
    /**
     * False if the amount does not change with the number of people. Default true.
     */
    scales?: boolean;
    note?: string;
    optional?: boolean;
    when?: When;
    /**
     * Omit when confirmed.
     */
    status?: "confirmed" | "planned" | "not-recorded";
  }[];
  /**
   * Independent ways of making it. Each choice has options. Doneness is a choice that can be split across people; with or without sherry is a choice made once for the dish.
   */
  choices?: {
    /**
     * Lower-case words joined by hyphens.
     */
    id: string;
    label: string;
    /**
     * True if different people at one meal can have different options. The plan then counts people per option.
     */
    split?: boolean;
    /**
     * What a person's preference is matched on, for example vegetable-doneness.
     */
    kind?: string;
    /**
     * @minItems 2
     */
    options: {
      /**
       * Lower-case words joined by hyphens.
       */
      id: string;
      label: string;
      detail?: string;
    }[];
  }[];
  /**
   * Optional grouping of steps that happen at different times, such as make ahead and finish.
   */
  stages?: {
    /**
     * Lower-case words joined by hyphens.
     */
    id: string;
    label: string;
    when?: string;
  }[];
  /**
   * In method order. Each step is one row on a plan.
   *
   * @minItems 1
   */
  steps: {
    /**
     * Lower-case words joined by hyphens.
     */
    id: string;
    stage?: string;
    /**
     * What to do, as an instruction.
     */
    text: string;
    /**
     * The method lines shown when the step is opened.
     */
    detail?: string[];
    /**
     * action: something you do, taking activeMinutes. fixed: a timer of known length. probe: ends when a probe reaches its target. hold: resting or keeping warm, which can stretch.
     */
    kind: "action" | "fixed" | "probe" | "hold";
    /**
     * action only: hands-on time. Default 5.
     */
    activeMinutes?:
      | number
      | {
          min: number;
          max: number;
        };
    /**
     * fixed: the timer length. probe: the estimate used for planning until readings arrive. hold: the minimum, default 0. Not used on an action.
     */
    minutes?:
      | number
      | {
          min: number;
          max: number;
        };
    /**
     * hold only: the longest it can wait. Omit if it can wait indefinitely.
     */
    maxMinutes?: number;
    /**
     * What the alert says when the timer ends, with the place: Take the joint out of the small oven.
     */
    endText?: string;
    /**
     * What must finish first. Default: the previous step in this recipe. An empty list means nothing.
     *
     * Items: A step id in this recipe, or part-id/step-id for a step in one of its parts.
     */
    after?: string[];
    /**
     * Pins the step to the meal instead of to its neighbours.
     */
    anchor?: {
      to: "serve" | "day-before" | "morning";
      /**
       * Minutes before serving that this step must END. Default 0.
       */
      offsetMinutes?: number;
      /**
       * day-before and morning only: just this step is done then. Without it, so is every step after it, up to the next one with an anchor.
       */
      only?: true;
    };
    /**
     * The earliest this step can be done, for somebody who wants it out of the way. It is timed with the rest unless the plan says to get ahead. For something that must be done early, use anchor.
     */
    ahead?: "day-before" | "morning";
    /**
     * Short generic name. The planner treats it as busy for the whole step.
     */
    equipment?: string;
    /**
     * What the equipment should be set to, compared with what an oven reports.
     */
    setting?: {
      mode?: string;
      temperature?: number;
      note?: string;
    };
    /**
     * @maxItems 4
     */
    probes?: {
      /**
       * Where it goes: thickest part of the thigh.
       */
      place: string;
      /**
       * Degrees C. On a probe step, the first probe to reach its target ends the step unless the step's allProbes is true.
       */
      target?: number;
      /**
       * Degrees C. The lowest safe temperature for this food in this place. The target can never be below it, and a plan's adaptation can never lower or remove it.
       */
      safeMinimum?: number;
      /**
       * What it is in, as a key of config/food-safety.json, for example poultry. The target can never be below that food's minimum. A probe with a target needs this, a safeMinimum, or both.
       */
      food?: string;
    }[];
    /**
     * The step, with the steps listed in with, is done this many times in a row: batches. The steps in with must be the ones straight after this one.
     */
    repeat?: {
      times: number;
      with?: string[];
      label?: string;
    };
    /**
     * Ingredient ids used in this step.
     */
    uses?: string[];
    /**
     * The part of an ingredient this step itself takes, by ingredient id, as a fraction of all there is of it: 0.5 for half, 0.667 for 100 of 150g. It stays right when the amount is changed or scaled. Each id is also in `uses`. On a step that is repeated it is for all its batches together, and each batch is shown its even share. Left out where a step takes all of what it uses.
     */
    takes?: {
      [k: string]: number;
    };
    /**
     * The foods this step sears all over, as keys of config/food-safety.json. A probe in a food whose rule is to be seared needs a step before it that does.
     *
     * @minItems 1
     *
     * Items: Lower-case words joined by hyphens.
     */
    sears?: string[];
    when?: When;
    status?: "confirmed" | "planned" | "not-recorded";
    /**
     * True if every probe on this step must reach its target before the step ends. Default false.
     */
    allProbes?: boolean;
  }[];
  /**
   * Things about the recipe that are not recorded. Shown as gaps, never guessed. Gaps about one occasion belong in that cook record.
   */
  gaps?: {
    about?: string;
    ask?: string;
    text: string;
  }[];
}
/**
 * Applies only when this choice is made. Keys are choice ids, values are option ids.
 */
export interface When {
  /**
   * Lower-case words joined by hyphens.
   */
  [k: string]: string;
}
