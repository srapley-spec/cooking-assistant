/** What is marked for checking on a draft, once the assistant has changed it. */
import {
  valueAt,
  type DraftContent,
  type DraftFlag,
  type FoodSafety,
  type Problem,
} from '@cooking-assistant/core';
import { kitchenGaps, type AtHome } from './kitchen-fit.ts';
import { checksOn, withPaths } from './new-recipes.ts';
import { writtenTemperatureFlags } from './temperatures.ts';

/**
 * A flag's path from the start of the draft, by id wherever there is one, because a place in a list
 * is somebody else's once an ingredient has gone.
 */
function steadyPath(content: DraftContent, path: string): string {
  const keys = (/^(recipe|parts)(\/|$)/.test(path) ? path : `recipe/${path}`).split('/');
  return keys
    .map((key, index) => {
      const at = keys.slice(0, index).join('/');
      if (!at || !Array.isArray(valueAt(content, at))) return key;
      const id = valueAt(content, `${at}/${key}/id`);
      return typeof id === 'string' ? id : key;
    })
    .join('/');
}

const steady = (content: DraftContent, flags: DraftFlag[]): DraftFlag[] =>
  flags.map(({ path, text }) => ({ path: steadyPath(content, path), text }));

/** What a draft is checked against. */
interface Known {
  foodSafety: FoodSafety | undefined;
  home: AtHome;
}

/** What the app itself sees in a draft, whoever wrote it. */
const ownFlags = (content: DraftContent, { foodSafety, home }: Known): DraftFlag[] =>
  steady(content, [
    ...checksOn(content, foodSafety),
    ...withPaths(content).flatMap(({ at, recipe }) => writtenTemperatureFlags(recipe, at)),
    ...kitchenGaps(content, home).flags,
  ]);

const includes = (flags: DraftFlag[], { path, text }: DraftFlag): boolean =>
  flags.some((one) => one.path === path && one.text === text);

interface Changed {
  /** What the flags were written about. */
  before: DraftContent;
  after: DraftContent;
}

/**
 * What was marked stays marked, unless the line has gone or the app can see that it is put right.
 * What the change itself brings in to check is added.
 */
export function flagsAfter(
  flags: DraftFlag[],
  { before, after }: Changed,
  known: Known,
): DraftFlag[] {
  const had = ownFlags(before, known);
  const has = ownFlags(after, known);
  const isGone = ({ path }: DraftFlag) =>
    valueAt(before, path) !== undefined && valueAt(after, path) === undefined;
  const kept = steady(before, flags).filter(
    (flag) => !isGone(flag) && (!includes(had, flag) || includes(has, flag)),
  );
  return [...kept, ...has.filter((flag) => !includes(had, flag))];
}

/** What a change leaves out about the equipment at home. What was left out before it is not its job. */
export function newGaps({ before, after }: Changed, home: AtHome): Problem[] {
  const had = steady(before, kitchenGaps(before, home).flags);
  const { better, flags } = kitchenGaps(after, home);
  const has = steady(after, flags);
  return better.filter((_, index) => {
    const flag = has[index];
    return flag !== undefined && !includes(had, flag);
  });
}
