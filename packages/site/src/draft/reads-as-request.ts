/** Words that belong in something said to somebody, and not in the name of a food. */
const SAID =
  /(?:^|[\s,.])(?:i|i['’]m|i['’]ve|we|we['’]ve|my|but|instead|rather than|swap|replace|don['’]t|haven['’]t|can['’]t|run out|ran out)(?=$|[\s,.])/i;
const ORDER = /^(?:no|use|change|make|remove|take|add|leave)\s/i;

/** "I have plain flour but no self-raising", typed where the name of an ingredient goes. */
export const readsAsRequest = (words: string): boolean =>
  SAID.test(words) || ORDER.test(words.trim());
