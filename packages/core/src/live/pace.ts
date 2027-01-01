/**
 * Who sets the pace of a cook. A meal of several dishes runs by the clock, so that everything is
 * ready together. One dish goes at the cook's own pace: nothing in it begins, and nothing is
 * announced, until somebody says that it has begun.
 */
import { inOrder } from '../timeline/node.ts';
import type { CookPace, LiveStep } from './types.ts';

interface Courses {
  courses: readonly { dishes: readonly string[] }[];
}

/** One dish has nothing to be ready together with. */
export const paceOf = ({ courses }: Courses): CookPace =>
  courses.flatMap(({ dishes }) => dishes).length === 1 ? 'own' : 'clock';

/** A step that goes on by itself once begun: a timer, a hold or a wait for a probe. */
export const runsByItself = ({ kind }: Pick<LiveStep, 'kind'>): boolean => kind !== 'action';

/**
 * Whether a step still waits for somebody to begin it. At the cook's own pace everything does:
 * something done by hand until it is marked, and a timer until somebody starts it.
 */
export const awaitsStart = (
  { startedAt }: Pick<LiveStep, 'startedAt'>,
  pace: CookPace | undefined,
): boolean => pace === 'own' && startedAt === undefined;

interface Written {
  id: string;
  recipeId: string | null;
  /** The step in its recipe. */
  stepId: string;
  after?: string[];
}

/**
 * The steps in the order their recipes are written in, which is the order somebody reads and does
 * them: a recipe's steps together and in its own order, and nothing before a step it waits for.
 * `steps` come in time order, which settles where each recipe starts and anything else.
 */
export function writtenOrder(
  steps: readonly Written[],
  recipes: Readonly<Record<string, { steps: readonly { id: string }[] } | undefined>>,
): string[] {
  const recipeIds = [...new Set(steps.map(({ recipeId }) => recipeId))];
  const placeOf = ({ recipeId, stepId }: Written): [number, number] => {
    const written = recipeId === null ? undefined : recipes[recipeId]?.steps;
    return [recipeIds.indexOf(recipeId), written?.findIndex(({ id }) => id === stepId) ?? -1];
  };
  const places = new Map(steps.map((step) => [step, placeOf(step)]));
  const byPlace = steps.toSorted((a, b) => {
    const [[recipeA = 0, stepA = 0], [recipeB = 0, stepB = 0]] = [
      places.get(a) ?? [],
      places.get(b) ?? [],
    ];
    return recipeA - recipeB || stepA - stepB;
  });
  const { sorted, stuck } = inOrder(byPlace);
  return [...sorted, ...stuck].map(({ id }) => id);
}
