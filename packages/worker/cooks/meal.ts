/** What was cooked: in the app, from its own history and plan, or else from its public record. */
import type { CookRecord, Plan, Target } from '@cooking-assistant/core';
import { ApiError } from '../api/api-error.ts';
import { copiedLibrary, type Library } from '../data/library.ts';
import type { Env } from '../env.ts';
import { unwrap } from '../live/outcome.ts';
import type { CookHistory } from '../live/record.ts';
import { cookExists, cookObject, isDeleted } from '../store/cooks.ts';
import { getPlan } from '../store/plans.ts';
import { gapsOf, whatHappened, type Happened } from './record.ts';
import { recordedCook } from './recorded.ts';
import { recipesTo } from './step-path.ts';

/** One the app ran. */
interface CookedHere {
  history: CookHistory;
  /** Null for the invented example, or if the plan has been deleted since. */
  plan: Plan | null;
}

export interface CookedMeal {
  /** Null as for a cook here, and for one known only by its public record. */
  plan: Plan | null;
  name?: string | undefined;
  menu?: string | undefined;
  date: string;
  courses: string[];
  /** In the order of the meal. Without a plan or a menu, in the order they were started. */
  dishes: string[];
  /** Every dish and part that was cooked. */
  recipeIds: string[];
  steps: string[];
  adaptations?: CookRecord['adaptations'];
  finished: boolean;
  /** It comes from the public record, so it is public already. */
  isRecord: boolean;
  gaps: CookRecord['gaps'];
  happened: Happened;
}

/** What a meal is called: its own name, or its menu's. */
export const nameOf = (
  meal: { name?: string | undefined; menu?: string | undefined } | null,
  menus: Readonly<Record<string, { name: string }>>,
) => meal?.name ?? menus[meal?.menu ?? '']?.name;

const noSuchCook = () => new ApiError('not-found', 'There is no such cook.');

const once = (ids: string[]): string[] => [...new Set(ids)];

const dishOf = (step: string): string => step.split('/')[0] ?? '';

export async function cookedHere(env: Env, cook: string): Promise<CookedHere> {
  // A deleted cook is as if it had never been, for the debrief, a record, publishing and marking.
  if (!(await cookExists(env, cook)) || (await isDeleted(env, cook))) throw noSuchCook();
  const history = unwrap(await cookObject(env, cook).history());
  const saved = history.plan ? await getPlan(env, history.plan) : null;
  return { history, plan: saved?.plan ?? null };
}

function fromHistory({ history, plan }: CookedHere): CookedMeal {
  const steps = [...history.prep, ...history.steps];
  const happened = whatHappened(history);
  const recipeIds = once(
    steps
      .filter(({ recipeId }) => recipeId !== null)
      .flatMap(({ id, recipeId }) => [...recipesTo(id), recipeId ?? '']),
  );
  return {
    ...{ plan, name: plan?.name, menu: plan?.menu, adaptations: plan?.adaptations },
    date: plan?.date ?? history.startedAt.slice(0, 10),
    courses: (plan?.courses ?? []).map(({ id }) => id),
    dishes: once(
      plan
        ? plan.courses.flatMap(({ dishes }) => dishes)
        : history.steps.map(({ id }) => dishOf(id)).filter((id) => recipeIds.includes(id)),
    ),
    ...{ recipeIds, steps: steps.map(({ id }) => id) },
    ...{ finished: history.finishedAt !== null, isRecord: false, gaps: gapsOf(happened) },
    happened,
  };
}

/** The menu may have changed since, so only what the record says was cooked is taken from it. */
function fromRecord(record: CookRecord, { menus, recipes }: Library): CookedMeal {
  const { name, menu, date, adaptations, gaps } = record;
  const steps = record.steps.map(({ id }) => id);
  // A step can also be something somebody added on the day, which is in no recipe.
  const recipeIds = once([
    ...Object.keys(record.pins ?? {}),
    ...steps.flatMap(recipesTo).filter((id) => recipes[id] !== undefined),
  ]);
  const onMenu = (menus[menu ?? '']?.courses ?? []).flatMap(({ dishes }) => dishes);
  return {
    ...{ plan: null, name, menu, date, adaptations, gaps, recipeIds, steps },
    courses: record.courses.map(({ id }) => id),
    dishes: once([...onMenu, ...steps.map(dishOf)]).filter((id) => recipeIds.includes(id)),
    ...{ finished: true, isRecord: true },
    happened: { steps: record.steps, probes: record.probes ?? [] },
  };
}

export async function cookedMeal(env: Env, cook: string): Promise<CookedMeal> {
  if (await cookExists(env, cook)) return fromHistory(await cookedHere(env, cook));
  const record = await recordedCook(env, cook);
  if (!record) throw noSuchCook();
  return fromRecord(record, await copiedLibrary(env));
}

/** Everything about this cook that feedback, a heart or a photo can be about. */
export const targetsOf = ({ menu, courses, recipeIds, steps }: CookedMeal): Target[] => [
  ...(menu ? [{ level: 'menu' as const, id: menu }] : []),
  ...courses.map((id) => ({ level: 'course' as const, id })),
  ...recipeIds.map((id) => ({ level: 'recipe' as const, id })),
  ...steps.map((id) => ({ level: 'step' as const, id })),
];

export function requireTarget(meal: CookedMeal, target: Target): void {
  if (targetsOf(meal).some(({ level, id }) => level === target.level && id === target.id)) return;
  throw new ApiError('invalid', 'That is not part of this cook.', [
    { path: 'target', message: 'is not part of this cook' },
  ]);
}
