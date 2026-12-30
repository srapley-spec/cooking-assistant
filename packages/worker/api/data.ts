/** Recipes and menus a person typed or edited. Their own change, so it needs no proposal. */
import {
  declaredChange,
  filingChange,
  menuChange,
  recipeChange,
  type Saving,
} from '../data/documents.ts';
import { copiedLibrary, library, type Library } from '../data/library.ts';
import { save, type Change } from '../data/save.ts';
import { asUntested, markCooked, markNotCooked, notCookedIn } from '../data/untested.ts';
import { photosOfDishes } from '../store/photos.ts';
import { ApiError } from './api-error.ts';
import { declaration, document, filing, notCooked } from './data-shapes.ts';
import { json, noContent } from './respond.ts';
import { route } from './route.ts';

type Prepare = (library: Library, sent: { id: string }, saving: Saving) => Change;

function savingRoutes(folder: string, prepare: Prepare) {
  return [
    route({
      method: 'POST',
      path: `/${folder}`,
      access: 'device',
      shape: document,
      async handle({ env, body }) {
        const commit = await save(env, (library) => prepare(library, body, 'new'));
        return json({ id: body.id, commit }, 201);
      },
    }),
    route({
      method: 'PUT',
      path: `/${folder}/:id`,
      access: 'device',
      shape: document,
      async handle({ env, body, param }) {
        if (body.id !== param('id')) {
          throw new ApiError('invalid', 'The id cannot be changed.', [
            { path: 'id', message: 'does not match the address' },
          ]);
        }
        const commit = await save(env, (library) => prepare(library, body, 'existing'));
        return json({ id: body.id, commit }, 201);
      },
    }),
  ];
}

/** Only the filing is sent, so a screen drawn from an old copy cannot undo a newer change. */
const filingRoute = route({
  method: 'PUT',
  path: '/recipes/:id/filing',
  access: 'device',
  shape: filing,
  async handle({ env, body, param }) {
    const id = param('id');
    const commit = await save(env, (library) => filingChange(library, id, body));
    return json({ id, commit }, 201);
  },
});

/** A person's own word, which is why an assistant has no way to send it. */
const declaredRoute = route({
  method: 'PUT',
  path: '/recipes/:id/declared',
  access: 'device',
  shape: declaration,
  async handle({ env, body, param }) {
    const id = param('id');
    const commit = await save(env, (library) => declaredChange(library, id, body));
    const { recipes } = await copiedLibrary(env);
    return json({ id, commit, entries: recipes[id]?.[body.list] ?? [] }, 201);
  },
});

/**
 * Every recipe and menu as stored now, the lists they are filed under, and what is private about
 * them: which are not cooked yet, and the household's photos. The site's own copy is
 * written when it is built, so this is how anything saved since then is seen at once.
 */
const savedRoute = route({
  method: 'GET',
  path: '/library',
  access: 'device',
  async handle({ env }) {
    const { recipes, menus, categories } = await library(env);
    const [notCooked, photos] = await Promise.all([notCookedIn(env, recipes), photosOfDishes(env)]);
    return json({ recipes, menus, categories, notCooked, photos });
  },
});

export const dataRoutes = [
  filingRoute,
  declaredRoute,
  savedRoute,
  ...savingRoutes('recipes', (library, recipe, saving) =>
    recipeChange(
      library,
      [{ at: '', recipe: saving === 'new' ? asUntested(recipe) : recipe }],
      saving,
    ),
  ),
  ...savingRoutes('menus', menuChange),
  route({
    method: 'POST',
    path: '/recipes/:id/cooked',
    access: 'device',
    async handle({ env, param }) {
      await markCooked(env, param('id'));
      return noContent();
    },
  }),
  route({
    method: 'POST',
    path: '/recipes/:id/not-cooked',
    access: 'device',
    shape: notCooked,
    async handle({ env, body, param }) {
      await markNotCooked(env, param('id'), body.recipes);
      return noContent();
    },
  }),
];
