/** What people thought of a meal, and its photos: hearts, feedback, the debrief and publishing. */
import type { HeartPerson, PublishChoice } from '@cooking-assistant/core';
import { cookedMeal, requireTarget } from '../cooks/meal.ts';
import {
  debriefOf,
  previewRecord,
  publishCook,
  savedCooks,
  unpublishedCooks,
} from '../cooks/publish.ts';
import config from '../config/assistant.json';
import { cleanPhoto } from '../photos/jpeg.ts';
import { addFeedback, allFeedback, feedbackOn } from '../store/feedback.ts';
import { heartPeople } from '../store/heart-people.ts';
import { listHearts, setHeart } from '../store/hearts.ts';
import { addPhoto, addressesOf, getImage, removePhoto } from '../store/photos.ts';
import { ApiError } from './api-error.ts';
import * as shapes from './assistant-shapes.ts';
import { json, noContent, unchangingFile } from './respond.ts';
import { route } from './route.ts';
import { publishSeen } from './shapes.ts';

const noPhoto = () => new ApiError('not-found', 'There is no such photo.');

const canGive = (people: readonly HeartPerson[], by: string): boolean =>
  people.some(({ id }) => id === by);

const heartRoutes = [
  route({
    method: 'GET',
    path: '/hearts',
    access: 'device',
    async handle({ env }) {
      const [people, hearts] = await Promise.all([heartPeople(env), listHearts(env)]);
      // A heart taken away from somebody is kept, in case it is given back, and not shown.
      return json({ people, hearts: hearts.filter(({ by }) => canGive(people, by)) });
    },
  }),
  route({
    method: 'POST',
    path: '/hearts',
    access: 'device',
    shape: shapes.heart,
    async handle({ env, body: { on, ...heart } }) {
      if (!canGive(await heartPeople(env), heart.by)) {
        throw new ApiError('invalid', 'Not someone who has a heart to give.');
      }
      await setHeart(env, heart, on);
      return noContent();
    },
  }),
];

const feedbackRoutes = [
  route({
    method: 'GET',
    path: '/feedback',
    access: 'device',
    async handle({ env, request }) {
      const asked = Object.fromEntries(new URL(request.url).searchParams);
      const target = shapes.target.safeParse(asked).data;
      return json({ feedback: await (target ? feedbackOn(env, target) : allFeedback(env)) });
    },
  }),
  route({
    method: 'POST',
    path: '/cooks/:id/feedback',
    access: 'device',
    shape: shapes.feedback,
    async handle({ env, param, body, device }) {
      const { by = device.person, target = null, text, verdict } = body;
      const meal = await cookedMeal(env, param('id'));
      if (target) requireTarget(meal, target);
      await addFeedback(env, { cook: param('id'), by, target, text, verdict });
      return noContent();
    },
  }),
  route({
    method: 'POST',
    path: '/cooks/:id/notes',
    access: 'device',
    shape: shapes.note,
    async handle({ env, param, body: { by, text }, device }) {
      await cookedMeal(env, param('id'));
      const note = { target: null, verdict: 'note' as const };
      await addFeedback(env, { cook: param('id'), by: by ?? device.person, text, ...note });
      return noContent();
    },
  }),
];

const photoRoutes = [
  route({
    method: 'POST',
    path: '/photos',
    access: 'device',
    shape: shapes.photo,
    maxBodyBytes: config.maxBodyBytes,
    async handle({ env, body: { image, small, target, cook, caption } }) {
      if (cook) requireTarget(await cookedMeal(env, cook), target);
      const id = await addPhoto(env, {
        ...{ image: cleanPhoto(image), small: small && cleanPhoto(small) },
        ...{ target, cook, caption },
      });
      return json(addressesOf(id), 201);
    },
  }),
  route({
    method: 'GET',
    path: '/photos/:id',
    access: 'device',
    async handle({ env, param, request }) {
      const isSmall = new URL(request.url).searchParams.get('size') === 'small';
      const image = await getImage(env, param('id'), isSmall ? 'small' : 'whole');
      if (!image) throw noPhoto();
      return unchangingFile(image, 'image/jpeg');
    },
  }),
  route({
    method: 'DELETE',
    path: '/photos/:id',
    access: 'device',
    async handle({ env, param }) {
      if (!(await removePhoto(env, param('id')))) throw noPhoto();
      return noContent();
    },
  }),
];

/** The same ticks as publishing, in the address: ?notes=true&feedback=true&photos=a,b */
function choiceIn(url: string): PublishChoice {
  const asked = new URL(url).searchParams;
  return {
    notes: asked.get('notes') === 'true',
    feedback: asked.get('feedback') === 'true',
    photos: (asked.get('photos') ?? '').split(',').filter(Boolean),
  };
}

const recordRoutes = [
  route({
    method: 'GET',
    path: '/cooks/unpublished',
    access: 'device',
    handle: async ({ env }) => json({ cooks: await unpublishedCooks(env) }),
  }),
  route({
    method: 'GET',
    path: '/cooks/saved',
    access: 'device',
    handle: async ({ env }) => json({ cooks: await savedCooks(env) }),
  }),
  route({
    method: 'GET',
    path: '/cooks/:id/debrief',
    access: 'device',
    handle: async ({ env, param }) => json(await debriefOf(env, param('id'))),
  }),
  route({
    method: 'GET',
    path: '/cooks/:id/record-preview',
    access: 'device',
    handle: async ({ env, param, request }) =>
      json(await previewRecord(env, param('id'), choiceIn(request.url))),
  }),
  route({
    method: 'POST',
    path: '/cooks/:id/publish',
    access: 'device',
    shape: publishSeen,
    async handle({ env, param, body }) {
      const commit = await publishCook(env, param('id'), body);
      return json({ id: param('id'), commit }, 201);
    },
  }),
];

export const memoryRoutes = [...heartRoutes, ...feedbackRoutes, ...photoRoutes, ...recordRoutes];
