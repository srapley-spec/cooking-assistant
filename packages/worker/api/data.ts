/** Recipes and menus a person typed or edited. Their own change, so it needs no proposal. */
import { menuChange, recipeChange, type Saving } from '../data/documents.ts';
import type { Library } from '../data/library.ts';
import { save, type Change } from '../data/save.ts';
import { markCooked } from '../data/untested.ts';
import { ApiError } from './api-error.ts';
import { document } from './data-shapes.ts';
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

export const dataRoutes = [
  ...savingRoutes('recipes', (library, recipe, saving) =>
    recipeChange(library, [{ at: '', recipe }], saving),
  ),
  ...savingRoutes('menus', menuChange),
  route({
    method: 'POST',
    path: '/recipes/:id/cooked',
    access: 'device',
    async handle({ env, param, device }) {
      await markCooked(env, param('id'), device.person);
      return noContent();
    },
  }),
];
