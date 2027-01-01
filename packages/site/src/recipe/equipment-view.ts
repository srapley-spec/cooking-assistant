/** What a recipe needs to cook it with, and which of it is on the kitchen's own list. */
import type { Kitchen, Recipe, Step } from '@cooking-assistant/core';
import tools from '../config/everyday-tools.json';
import { formatHeat } from '../format/measures.ts';
import { readable } from '../format/words.ts';

export interface Needed {
  /** As the recipe names it: the id of a piece, or words such as "large saucepan". */
  name: string;
  /** Each way it is set, in the order it is needed. */
  settings: string[];
}

export interface EquipmentView {
  /** On the kitchen's list. Everything, while there is no list to compare with. */
  listed: string[];
  notListed: string[];
  /** Bowls, knives and the like, which nobody puts on a list of equipment. */
  everyday: string[];
}

type Piece = Kitchen['equipment'][number];

const settingOf = ({ setting }: Step): string =>
  setting ? formatHeat(setting) || (setting.note ?? '') : '';

/** The most probes that any one step reads. */
function probesIn(steps: Step[]): string[] {
  const most = Math.max(0, ...steps.map(({ probes = [] }) => probes.length));
  if (most === 0) return [];
  return [most === 1 ? 'temperature probe' : `${most} temperature probes`];
}

const isProbe = (name: string): boolean => /\bprobes?\b/i.test(name);

/** In the order the steps need it, then what the recipes only list. */
export function neededFor(recipes: Recipe[]): Needed[] {
  const settings = new Map<string, Set<string>>();
  const need = (name: string, setting = '') => {
    const known = settings.get(name) ?? new Set<string>();
    settings.set(name, setting === '' ? known : known.add(setting));
  };
  const steps = recipes.flatMap((recipe) => recipe.steps);
  for (const step of steps) if (step.equipment) need(step.equipment, settingOf(step));
  for (const name of recipes.flatMap(({ equipment = [] }) => equipment)) need(name);
  if (![...settings.keys()].some(isProbe)) for (const name of probesIn(steps)) need(name);
  return [...settings].map(([name, known]) => ({ name, settings: [...known] }));
}

/** In one form for comparing, so that "medium saucepans" are the saucepan. */
const asId = (words: string): string =>
  words
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .map((word) => word.replace(/s$/, ''))
    .join('-');

const says = (name: string, one: string): boolean => `-${asId(name)}-`.includes(`-${asId(one)}-`);
const isEveryday = ({ name }: Needed): boolean => tools.names.some((tool) => says(name, tool));

/** A label of one word, such as "Mixer", would also claim a hand mixer. */
const namesOf = ({ id, alsoFor = [], label = '' }: Piece): string[] => [
  ...[id, ...alsoFor],
  ...(label.includes(' ') ? [label] : []),
];

/** The piece that a recipe's words mean: "large saucepan" is one of the saucepans. */
function pieceFor(name: string, { equipment }: Kitchen): Piece | undefined {
  const matches = equipment.flatMap((piece) =>
    namesOf(piece)
      .filter((one) => says(name, one))
      .map((one) => ({ piece, length: one.length })),
  );
  return matches.sort((one, other) => other.length - one.length)[0]?.piece;
}

const line = (name: string, settings: string[]): string =>
  [name, settings.join(', then ')].filter(Boolean).join(': ');

const plainLine = ({ name, settings }: Needed): string => line(readable(name), settings);

/** One piece, named as the list does, unless the recipe says more: "Large saucepan". */
function linesFor(piece: Piece, needed: Needed[]): string[] {
  const known = [piece.id, ...(piece.alsoFor ?? [])];
  const settings = [...new Set(needed.flatMap((one) => one.settings))];
  const described = needed.filter(({ name }) => !known.includes(name));
  if (described.length === 0) return [line(piece.label ?? readable(piece.id), settings)];
  return described.map(({ name }, index) => line(readable(name), index === 0 ? settings : []));
}

/** Without a list, as for anybody not signed in, it is only what the recipe says. */
export function toEquipmentView(needed: Needed[], kitchen: Kitchen | null): EquipmentView {
  if (!kitchen || kitchen.equipment.length === 0) {
    return { listed: needed.map(plainLine), notListed: [], everyday: [] };
  }
  const found = needed.map((one) => ({ one, piece: pieceFor(one.name, kitchen) }));
  const pieces = [...new Set(found.flatMap(({ piece }) => piece ?? []))];
  const others = found.flatMap(({ one, piece }) => (piece ? [] : [one]));
  const isListed = ({ name }: Needed) => isProbe(name) && kitchen.probes > 0;
  const unlisted = others.filter((one) => !isListed(one));
  return {
    listed: [
      ...pieces.flatMap((piece) =>
        linesFor(
          piece,
          found.filter((each) => each.piece === piece).map(({ one }) => one),
        ),
      ),
      ...others.filter(isListed).map(plainLine),
    ],
    notListed: unlisted.filter((one) => !isEveryday(one)).map(plainLine),
    everyday: unlisted.filter(isEveryday).map(plainLine),
  };
}
