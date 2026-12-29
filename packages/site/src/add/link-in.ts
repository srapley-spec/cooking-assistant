const LINK = /https?:\/\/\S+/i;

const count = (text: string, letter: string): number => text.split(letter).length - 1;

/** A closing bracket belongs to an address that opened one, as many encyclopedia pages do. */
function withoutPunctuation(link: string): string {
  const last = link.at(-1) ?? '';
  const stray = last === ')' ? count(link, ')') > count(link, '(') : /[.,;:!?\]]/.test(last);
  return stray ? withoutPunctuation(link.slice(0, -1)) : link;
}

/** The first web address in what was typed or pasted, without the full stop after it. */
export function linkIn(text: string): string | undefined {
  const link = LINK.exec(text)?.[0];
  return link && withoutPunctuation(link);
}
