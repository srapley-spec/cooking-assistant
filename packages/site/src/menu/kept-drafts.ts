import type { KeyValueStorage } from '../live/kept.ts';
import { Kept } from '../live/kept.ts';
import meal from '../config/meal.json';
import type { MealDraft } from './meal-draft.ts';

const HOUR = 3_600_000;

/** Which meal it is: a plan, or a menu that has not been planned yet. */
export interface MealKey {
  menu: string;
  plan: string | undefined;
}

/** What was chosen, and the save it was chosen over: 0 when there was none. */
export interface Entered {
  draft: MealDraft;
  revision: number;
}

type AllKept = Record<string, Entered & { at: number }>;

const nameOf = ({ menu, plan }: MealKey): string =>
  plan === undefined ? `menu:${menu}` : `plan:${plan}`;

/** Choices not saved yet, so that looking at another screen and coming back loses nothing. */
export class KeptDrafts {
  private readonly kept: Kept<AllKept>;

  constructor(storage: KeyValueStorage) {
    this.kept = new Kept(storage, 'meal-drafts');
  }

  private all(): AllKept {
    const fresh = Date.now() - meal.keepDraftHours * HOUR;
    return Object.fromEntries(
      Object.entries(this.kept.read() ?? {}).filter(([, { at }]) => at > fresh),
    );
  }

  read(key: MealKey): Entered | null {
    return this.all()[nameOf(key)] ?? null;
  }

  has(plan: string): boolean {
    return this.read({ plan, menu: '' }) !== null;
  }

  write(key: MealKey, entered: Entered): void {
    this.kept.write({ ...this.all(), [nameOf(key)]: { ...entered, at: Date.now() } });
  }

  /** Part of it is saved: what is still kept now belongs to that plan, over that save. */
  move(from: MealKey, to: MealKey, entered: Entered): void {
    this.forget(from);
    this.write(to, entered);
  }

  forget(key: MealKey): void {
    const others = Object.entries(this.all()).filter(([name]) => name !== nameOf(key));
    this.kept.write(Object.fromEntries(others));
  }

  clear(): void {
    this.kept.clear();
  }
}
