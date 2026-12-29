/**
 * What an ingredient must be without, said only in its note. The shopping list, Reminders and the
 * freezer go by the ingredient's name, so "bread" with the note "gluten-free" is bought as bread.
 */
import things from '../data/absences.json' with { type: 'json' };
import { plainDashes } from '../people/words.ts';
import type { Problem } from '../problem.ts';
import type { Ingredient, Recipe } from '../types.ts';

/** Only what people avoid: "without seeds" is about how to cut something up. */
const THING = String.raw`(?<thing>${things.join('|').replaceAll(' ', String.raw`\s+`)})s?`;
const LACKING = String.raw`(?:with\s+no|without|contains?\s+no|not\s+contain|free\s+(?:from|of)|no)\s+(?:any\s+)?(?<added>added\s+)?(?:tree\s+)?${THING}(?!\p{L})`;
/** Well before it too: "does not have to be gluten-free" is no need. */
const DENIED = String.raw`(?:(?<!\p{L})(?:not?|non|never|cannot)|n[’']?t)(?!\p{L})[^,()]{0,80}`;

/** "Gluten-free", but not "eggs free range", "isn't gluten-free" or "no gluten-free ones". */
const FREE_OF = new RegExp(
  String.raw`(?<!${DENIED})(?<!\p{L})${THING}[\s-]*free(?!\p{L})(?![\s-]+(?:range|from|of|to)(?!\p{L}))`,
  'giu',
);
const WITHOUT = new RegExp(String.raw`(?<!\p{L})${LACKING}`, 'giu');
/** In a note, the whole of what is between its commas: "no milk", but not "no milk needed". */
const ONLY_WITHOUT = new RegExp(String.raw`^(?:(?:must|should)\s+(?:be\s+)?)?${LACKING}$`, 'iu');

/** A note with one of these is a remark or a choice: "or a gluten-free one". */
const NOT_A_NEED = /(?<!\p{L})(?:or|if|unless|works?|instead|also|too|optional(?:ly)?)(?!\p{L})/iu;

const plain = (text: string) =>
  plainDashes(text).replace(/(?<!\p{L})GF(?!\p{L})/giu, 'gluten-free');

const freeOf = (thing: string) => `${thing}-free`;

interface Absence {
  thing: string;
  /** How to say it in a name. "No added sugar" is not "sugar-free". */
  said: string;
}

const absences = (found: Iterable<RegExpExecArray | null>): Absence[] =>
  [...found].flatMap((match) => {
    const { thing: written, added } = match?.groups ?? {};
    if (written === undefined) return [];
    const thing = written.toLowerCase();
    return [{ thing, said: added ? `no added ${thing}` : freeOf(thing) }];
  });

const absentInName = (item: string): Absence[] =>
  absences([...plain(item).matchAll(FREE_OF), ...plain(item).matchAll(WITHOUT)]);

const absentInNote = (note: string): Absence[] =>
  plain(note)
    .split(/[.;]/)
    .filter((sentence) => !NOT_A_NEED.test(sentence))
    .flatMap((sentence) =>
      absences([
        ...sentence.matchAll(FREE_OF),
        ...sentence.split(/[,()]/).map((part) => ONLY_WITHOUT.exec(part.trim())),
      ]),
    );

function missingFromName({ item, note = '' }: Ingredient): string[] {
  const named = new Set(absentInName(item).map(({ said }) => said));
  const missing = absentInNote(note).filter(
    ({ thing, said }) => !named.has(said) && !named.has(freeOf(thing)),
  );
  return [...new Set(missing.map(({ said }) => said))];
}

export const absencesOnlyInNotes = ({ ingredients }: Recipe): Problem[] =>
  ingredients.flatMap((ingredient, index) =>
    missingFromName(ingredient).map((said) => ({
      path: `ingredients/${index}/note`,
      message: `the shopping list leaves notes out, so put "${said}" in the ingredient's name`,
    })),
  );
