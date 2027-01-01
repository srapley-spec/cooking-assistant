/** Steps of a new recipe that leave out which of the equipment at home to use, or how to set it. */
import {
  type DraftContent,
  type DraftFlag,
  type Problem,
  type Step,
} from '@cooking-assistant/core';
import words from '../config/heat-words.json';
import type { equipmentAtHome } from './facts.ts';
import { withPaths } from './new-recipes.ts';

export type AtHome = Pick<
  Awaited<ReturnType<typeof equipmentAtHome>>,
  'equipment' | 'isOurKitchen'
>;

type Piece = AtHome['equipment'][number];

interface Missing {
  /** What the model is told, when it is asked to put it right. */
  message: string;
  /** What the person checking the draft is told, if it was not put right. */
  text: string;
}

/** Only what a step tells somebody to do: "Roast it", and not "before you roast it". */
const toDo = (verbs: string[]) =>
  `(?:^|[.,;:]\\s*|\\b(?:${words.before.join('|')})\\s+)(?:${verbs.join('|')})\\b`;
const COOKS = new RegExp(toDo(words.cooks), 'i');
const HEATS_THE_OVEN = new RegExp(`${toDo(words.heatsTheOven)}[^.;]*\\boven\\b`, 'i');

const isTimed = ({ kind }: Step): boolean => kind === 'fixed' || kind === 'probe';

const NO_PIECE: Missing = {
  message: 'cooks something, so name the piece of facts.equipment that does it, by its id',
  text: 'This does not say which of your equipment to use.',
};
const NO_HEAT: Missing = {
  message: 'needs setting.temperature, for that mode',
  text: 'This does not say how hot to heat the oven.',
};
const noMode = ({ id, modes = [], label = id }: Piece): Missing => ({
  message: `needs setting.mode, one of: ${modes.join(', ')}`,
  text: `This does not say which setting to use on the ${label.toLowerCase()}.`,
});

const pieceFor = ({ equipment }: AtHome, named: string): Piece | undefined =>
  equipment.find(({ id, alsoFor = [] }) => id === named || alsoFor.includes(named));

function hasItsMode({ modes = [] }: Piece, { setting }: Step): boolean {
  const mode = setting?.mode?.trim().toLowerCase();
  return modes.length === 0 || modes.some((one) => one.toLowerCase() === mode);
}

const heatsTheOven = ({ text }: Step): boolean => HEATS_THE_OVEN.test(text);
const hasHeat = ({ setting }: Step): boolean => setting?.temperature !== undefined;
const isHot = (step: Step): boolean => heatsTheOven(step) || hasHeat(step);
const cooks = (step: Step): boolean => isHot(step) || (isTimed(step) && COOKS.test(step.text));

/** What is missing from one step. A pan or a tin that is not on the list is nobody's mistake. */
function missingFrom(step: Step, home: AtHome): Missing | undefined {
  if (!cooks(step)) return undefined;
  const { equipment: named = '' } = step;
  const piece = pieceFor(home, named);
  if (!piece) return isHot(step) || named === '' ? NO_PIECE : undefined;
  if (!hasItsMode(piece, step)) return noMode(piece);
  return heatsTheOven(step) && !hasHeat(step) ? NO_HEAT : undefined;
}

/** The same things twice: for the model to put right, and for the person if it does not. */
export function kitchenGaps(
  content: DraftContent,
  home: AtHome,
): { better: Problem[]; flags: DraftFlag[] } {
  const gaps = home.isOurKitchen
    ? withPaths(content).flatMap(({ at, recipe }) =>
        recipe.steps.flatMap((step, index) => {
          const missing = missingFrom(step, home);
          return missing ? [{ ...missing, at, path: `steps/${index}` }] : [];
        }),
      )
    : [];
  return {
    better: gaps.map(({ at, path, message }) => ({ path: `${at || 'recipe/'}${path}`, message })),
    flags: gaps.map(({ at, path, text }) => ({ path: `${at}${path}`, text })),
  };
}
