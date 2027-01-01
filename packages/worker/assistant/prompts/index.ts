/** One set of instructions per job, kept as data beside this file. */
import type { AssistantJob } from '@cooking-assistant/core';
import adjust from './adjust.json';
import askStep from './ask-step.json';
import capture from './capture.json';
import changeDraft from './change-draft.json';
import changeRecipe from './change-recipe.json';
import common from './common.json';
import cupboard from './cupboard.json';
import debrief from './debrief.json';
import equipment from './equipment.json';
import fromCupboard from './from-cupboard.json';
import ideas from './ideas.json';
import invent from './invent.json';
import jobs from './jobs.json';
import madeFree from './made-free.json';
import listFreezer from './list-freezer.json';
import preference from './preference.json';
import prep from './prep.json';
import amounts from './amounts.json';
import swaps from './swaps.json';

/** A change is made by the same rules whether the recipe has been saved or not. */
const changing = [
  ...changeRecipe,
  ...swaps,
  ...equipment,
  ...cupboard,
  ...fromCupboard,
  ...jobs,
  ...prep,
  ...amounts,
  ...madeFree,
];

const inventing = [
  ...invent,
  ...equipment,
  ...cupboard,
  ...fromCupboard,
  ...jobs,
  ...prep,
  ...amounts,
  ...madeFree,
];

const written = (own: string[]) => [...own, ...common].join('\n');

export const PROMPTS: Readonly<Record<AssistantJob, string>> = {
  adjust: written([...adjust, ...cupboard, ...fromCupboard]),
  'ask-step': written([...askStep, ...cupboard]),
  'change-draft': written([...changeDraft, ...changing]),
  'change-recipe': written(changing),
  capture: written([...capture, ...equipment, ...jobs, ...prep, ...amounts, ...madeFree]),
  debrief: written(debrief),
  ideas: written([...ideas, ...cupboard]),
  invent: written(inventing),
  'list-freezer': written(listFreezer),
  preference: written(preference),
};

/** What a rule is about that only the app's own assistant is given. */
const needsMore = (rule: string, facts: readonly string[]): boolean =>
  rule.includes('`saidBefore`') ||
  rule.includes('person-1') ||
  [...rule.matchAll(/`facts\.(\w+)`/g)].some(([, name = '']) => !facts.includes(name));

/** How to write a new recipe, for somebody else's assistant: only the rules on what it is given. */
export const rulesForNew = (facts: readonly string[]): string[] =>
  inventing.filter((rule) => !needsMore(rule, facts));
