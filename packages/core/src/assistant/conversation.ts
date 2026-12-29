/** Talking through what to cook before there is a recipe. The device keeps it; the server does not. */

/** What a person can send in one conversation. Each one costs money. */
export const MAX_MESSAGES = 10;

export interface Said {
  by: 'person' | 'assistant';
  text: string;
}

/** Something to cook that is not a recipe yet, or one there is already. */
export interface MealIdea {
  name: string;
  /** One line about it. */
  about: string;
  minutes: number;
  /** The main things in it. */
  uses: string[];
  /** The id of the recipe there is for it. Without one, it still has to be written. */
  recipe?: string;
}

export const messagesIn = (said: readonly Said[]): number =>
  said.filter(({ by }) => by === 'person').length;

const describe = ({ name, about, minutes, uses }: MealIdea): string =>
  `${name}: ${about} ${minutes} minutes. Uses ${uses.join(', ')}.`;

/** An answer with its ideas, as the next question tells the assistant what it said. */
export const answerInWords = (answer: string, ideas: readonly MealIdea[]): string =>
  [answer, ...ideas.map(describe)].join('\n');

/** What to ask for when somebody picks an idea. */
export const askToWrite = (idea: MealIdea): string => `Write the recipe for ${describe(idea)}`;
