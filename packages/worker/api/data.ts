/** Recipes and menus a person typed or edited. Their own change, so it needs no proposal. */
import { menuChange, recipeChange, type Saving } from '../data/documents.ts';
import { library, type Library } from '../data/library.ts';
import { save, type Change } from '../data/save.ts';
import { ApiError } from './api-error.ts';
import { document } from './data-shapes.ts';
import { json } from './respond.ts';
import { route } from './route.ts';

type Prepare = (library: Library, sent: { id: string }, saving: Saving) => Change;

function savingRoutes(folder: string, prepare: Prepare) {
  return [
    route({
      method: 'POST',
      path: `/${folder}`,
      access: 'device',
      shape: document,
      async handle({ env, body, device }) {
        const commit = await save(env, device.person, (library) => prepare(library, body, 'new'));
        return json({ id: body.id, commit }, 201);
      },
    }),
    route({
      method: 'PUT',
      path: `/${folder}/:id`,
      access: 'device',
      shape: document,
      async handle({ env, body, param, device }) {
        if (body.id !== param('id')) {
          throw new ApiError('invalid', 'The id cannot be changed.', [
            { path: 'id', message: 'does not match the address' },
          ]);
        }
        const commit = await save(env, device.person, (library) =>
          prepare(library, body, 'existing'),
        );
        return json({ id: body.id, commit }, 201);
      },
    }),
  ];
}

/**
 * Every recipe and menu as stored now. The site's own list is written when it is built, so this is
 * how a recipe saved since then is seen at once.
 */
const savedRoute = route({
  method: 'GET',
  path: '/library',
  access: 'device',
  async handle({ env }) {
    const { recipes, menus } = await library(env);
    return json({ recipes, menus });
  },
});

export const dataRoutes = [
  savedRoute,
  ...savingRoutes('recipes', (library, recipe, saving) =>
    recipeChange(library, [{ at: '', recipe }], saving),
  ),
  ...savingRoutes('menus', menuChange),
];
