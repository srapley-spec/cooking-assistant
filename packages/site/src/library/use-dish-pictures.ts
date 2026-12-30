/** The household's photos of dishes, for a card that shows one and can change it. */
import type { StoredPhoto } from '@cooking-assistant/core';
import { addPhoto, removePhoto } from '../api/assistant.ts';
import type { Catalogue } from '../catalogue/catalogue.ts';
import type { Loading } from '../loading/use-loaded.ts';
import { toKeep } from '../photos/to-jpeg.ts';
import { useServices } from '../services.ts';
import { lookOf, type DishLook } from './dish-look.ts';

/** Both throw if it could not be saved. */
export interface PhotoChanges {
  add: (recipe: string, photo: File) => Promise<void>;
  /** For good. The one before it, if there is one, is the dish's picture again. */
  remove: (recipe: string, photo: string) => Promise<void>;
}

export interface DishPictures {
  lookOf: (recipe: string) => DishLook;
  /** Null while the photos are not known, and for good on a device that is not signed in. */
  changes: PhotoChanges | null;
}

export function withPhotos(
  catalogue: Catalogue,
  recipe: string,
  to: (photos: readonly StoredPhoto[]) => readonly StoredPhoto[],
): Catalogue {
  const { photos = {} } = catalogue;
  return { ...catalogue, photos: { ...photos, [recipe]: to(photos[recipe] ?? []) } };
}

/** Null until the catalogue is here. */
export function useDishPictures({ state, change }: Loading<Catalogue>): DishPictures | null {
  const { api } = useServices();
  if (state.kind !== 'ready') return null;
  const catalogue = state.value;
  const changes: PhotoChanges = {
    async add(recipe, photo) {
      const target = { level: 'recipe', id: recipe } as const;
      const { id, url, small } = await addPhoto(api, { ...(await toKeep(photo)), target });
      change((was) => withPhotos(was, recipe, (all) => [{ id, url, small }, ...all]));
    },
    async remove(recipe, photo) {
      await removePhoto(api, photo);
      change((was) => withPhotos(was, recipe, (all) => all.filter(({ id }) => id !== photo)));
    },
  };
  return {
    lookOf: (id) => lookOf(catalogue, catalogue.recipes[id] ?? { id }),
    changes: catalogue.photos ? changes : null,
  };
}
