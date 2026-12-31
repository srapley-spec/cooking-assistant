/** One set of instructions per job, kept as data beside this file. */
import type { AssistantJob } from '@cooking-assistant/core';
import adjust from './adjust.json';
import askStep from './ask-step.json';
import capture from './capture.json';
import changeRecipe from './change-recipe.json';
import common from './common.json';
import debrief from './debrief.json';
import equipment from './equipment.json';
import ideas from './ideas.json';
import invent from './invent.json';
import madeFree from './made-free.json';
import listFreezer from './list-freezer.json';
import preference from './preference.json';

const written = (own: string[]) => [...own, ...common].join('\n');

export const PROMPTS: Readonly<Record<AssistantJob, string>> = {
  adjust: written(adjust),
  'ask-step': written(askStep),
  'change-recipe': written([...changeRecipe, ...equipment, ...madeFree]),
  capture: written([...capture, ...equipment, ...madeFree]),
  debrief: written(debrief),
  ideas: written(ideas),
  invent: written([...invent, ...equipment, ...madeFree]),
  'list-freezer': written(listFreezer),
  preference: written(preference),
};
