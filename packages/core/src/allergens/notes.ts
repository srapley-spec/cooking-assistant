/**
 * What an ingredient must be without, said only in its note. The shopping list, Reminders and the
 * freezer go by the ingredient's name, so "bread" with the note "gluten-free" is bought as bread.
 */
import things from '../data/absences.json' with { type: 'json' };
import { plainDashes } from '../people/words.ts';
import type { Problem } from '../problem.ts';
import type { Ingredient, Recipe } from '../types.ts';

/** Only what people avoid: "without seeds" is about how to cut something up. */
const THING = String.raw`(?<thing>${things.join('|')})s?`;
const LACKING = String.raw`(?:with\s+no|without|contains?\s+no|not\s+contain|free\s+(?:from|of)|no)\s+(?:(?:any|added|tree)\s+)*${THING}(?!\p{L})`;

/** "Gluten-free", but not "milk, free-range eggs", "isn't gluten-free" or "no gluten-free ones". */
const FREE_OF = new RegExp(
  String.raw`(?<!(?:(?<!\p{L})(?:not?|non|never|cannot)|n[’']?t)[\s-]+(?:\p{L}+\s+){0,2})(?<!\p{L})${THING}[\s-]*free(?!\p{L})(?![\s-]+(?:range|from|of|to)(?!\p{L}))`,
  'giu',
);
const WITHOUT = new RegExp(String.raw`(?<!\p{L})${LACKING}`, 'giu');
/** In a note, the whole of what is between its commas: "no milk", but not "no milk needed". */
const ONLY_WITHOUT = new RegExp(String.raw`^(?:(?:must|should)\s+(?:be\s+)?)?${LACKING}$`, 'iu');

/** A note with one of these is a remark or a choice: "or a gluten-free one". */
const NOT_A_NEED = /(?<!\p{L})(?:or|if|unless|works?|instead|also|too|optional(?:ly)?)(?!\p{L})/iu;

const plain = (text: string) => plainDashes(text).replace(/(?<!\p{L})GF(?!\p{L})/gu, 'gluten-free');

const thingsIn = (found: Iterable<RegExpExecArray | null>): string[] =>
  [...found].flatMap((match) => match?.groups?.['thing']?.toLowerCase() ?? []);

const absentInName = (item: string): string[] =>
  thingsIn([...plain(item).matchAll(FREE_OF), ...plain(item).matchAll(WITHOUT)]);

const absentInNote = (note: string): string[] =>
  plain(note)
    .split(/[.;]/)
    .filter((sentence) => !NOT_A_NEED.test(sentence))
    .flatMap((sentence) =>
      thingsIn([
        ...sentence.matchAll(FREE_OF),
        ...sentence.split(/[,()]/).map((part) => ONLY_WITHOUT.exec(part.trim())),
      ]),
    );

function missingFromName({ item, note = '' }: Ingredient): string[] {
  const named = absentInName(item);
  return [...new Set(absentInNote(note))].filter((thing) => !named.includes(thing));
}

export const absencesOnlyInNotes = ({ ingredients }: Recipe): Problem[] =>
  ingredients.flatMap((ingredient, index) =>
    missingFromName(ingredient).map((thing) => ({
      path: `ingredients/${index}/note`,
      message: `the shopping list leaves notes out, so put "${thing}-free" in the ingredient's name`,
    })),
  );
