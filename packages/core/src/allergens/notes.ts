/**
 * What an ingredient must be without, said only in its note. The shopping list, Reminders and the
 * freezer go by the ingredient's name, so "bread" with the note "gluten-free" is bought as bread.
 */
import { says } from '../people/words.ts';
import type { Problem } from '../problem.ts';
import type { Ingredient, Recipe } from '../types.ts';

/** "Gluten-free", but not "free-range", "feel free to" or "until lump-free". */
const FREE_OF =
  /(?<!\p{L})(?!(?:feel|lump)[\s-])(\p{L}+)[\s-]+free(?!\p{L})(?![\s-]+(?:range|from|of|to)(?!\p{L}))/giu;

/** The whole of a note, or of what is between its commas: "without nuts", not "without stirring". */
const WITHOUT =
  /^(?:(?:with\s+no|without|free\s+(?:from|of)|no\s+added)\s+)(?:any\s+|added\s+)?(?!\p{L}+ing$)(\p{L}+(?:\s\p{L}+)?)$/iu;

/** A note with one of these is a remark or a choice: "or a gluten-free one", "not gluten-free". */
const NOT_A_NEED =
  /(?<!\p{L})(?:or|if|unless|works?|instead|also|too|optional(?:ly)?|not|non|never|\p{L}+n[’']?t)(?!\p{L})/iu;

function absentIn(note: string): { said: string; thing: string }[] {
  const sentences = note.split(/[.;]/).filter((sentence) => !NOT_A_NEED.test(sentence));
  const found = sentences.flatMap((sentence) => [
    ...sentence.matchAll(FREE_OF),
    ...sentence.split(/[,()]/).map((part) => WITHOUT.exec(part.trim())),
  ]);
  return found.flatMap((match) =>
    match ? [{ said: match[0].toLowerCase(), thing: match[1] ?? '' }] : [],
  );
}

const missingFromName = ({ item, note = '' }: Ingredient): string[] =>
  absentIn(note)
    .filter(({ thing }) => !says(item, thing))
    .map(({ said }) => said);

export const absencesOnlyInNotes = ({ ingredients }: Recipe): Problem[] =>
  ingredients.flatMap((ingredient, index) =>
    missingFromName(ingredient).map((said) => ({
      path: `ingredients/${index}/note`,
      message: `the shopping list leaves notes out, so put "${said}" in the ingredient's name`,
    })),
  );
