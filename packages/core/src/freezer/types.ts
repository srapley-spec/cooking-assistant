/** What is in the freezer. Private: held by the Worker, never committed. */

/** Between which days something was frozen. The same day twice when it is known exactly. */
export interface Frozen {
  /** Null when only "before then" is known. */
  from: string | null;
  to: string;
}

/** A guess good enough for a whole drawer. */
export type RoughlyFrozen = 'this-month' | 'few-months' | 'over-six-months';

export interface FrozenAmount {
  quantity: number;
  /** `g`, `portions`, `big bag`. Left out for something counted. */
  unit?: string | undefined;
}

export interface FrozenThing {
  name: string;
  /** Null when nobody said. */
  amount: FrozenAmount | null;
  /** What the household calls the drawer, shelf or freezer. */
  place: string;
  /** What kind of food, which decides how long it stays at its best. Null when not known. */
  kind: string | null;
  frozen: Frozen | null;
  /** The date on the packet, for food bought frozen. It is used instead of the kind. */
  bestBefore: string | null;
  /** Nobody is sure what it is. */
  unsure: boolean;
}

/** Why something is no longer there. `mistake`: it never was. */
export type FreezerExit = 'used' | 'thrown-away' | 'mistake';

/** Something the assistant read. The person checking it already said which drawer it is in. */
export interface ReadFrozenThing extends Omit<FrozenThing, 'place'> {
  /** What to look at again, or null when it was said or shown clearly. */
  check: string | null;
}

/** A meal still to come that is keeping some of it, or all of it when `quantity` is null. */
export interface FrozenFor {
  /** The plan's id. */
  plan: string;
  /** Empty when neither the plan nor its menu has a name. */
  name: string;
  date: string;
  quantity: number | null;
  unit: string | null;
}

export interface StoredFrozenThing extends FrozenThing {
  id: string;
  revision: number;
  keptFor?: FrozenFor[];
}

/** What the Worker answers with. */
export interface FreezerContents {
  things: StoredFrozenThing[];
}

/**
 * How good something still is. Never whether it is safe: food kept frozen stays safe.
 * - `past-best`: certainly past its best.
 * - `soon`: at its best for a short time more, or perhaps already past it.
 */
export type KeepingState = 'past-best' | 'soon' | 'later' | 'not-known';

export interface Keeping {
  state: KeepingState;
  /** The day it is at its best until, counted from the earliest it can have been frozen. */
  bestBy: string | null;
}
