/** How many photos one recipe can be read from. The screens and the server both keep to it. */
export const MAX_RECIPE_PHOTOS = 6;

/** One drawer: as it opens, and a layer or two down. */
export const MAX_FREEZER_PHOTOS = 3;

/**
 * The jobs that take minutes. They are done in the background, so that the person can leave the
 * page, and what comes of them waits to be found.
 */
export const BACKGROUND_JOBS = ['capture', 'invent', 'change-recipe', 'change-draft'] as const;
