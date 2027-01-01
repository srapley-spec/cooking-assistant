/** Requests for the assistant, drafts, proposals, hearts, photos and the debrief. */
import type {
  AssistantJob,
  AssistantReply,
  AssistantRequest,
  Debrief,
  Draft,
  DraftContent,
  DraftSummary,
  Face,
  Heart,
  HeartList,
  JpegImage,
  NewFeedback,
  Proposal,
  PublishChoice,
  PublishRequest,
  RecordPreview,
  SavedCook,
  Target,
  StoredPhoto,
  WorkStarted,
} from '@cooking-assistant/core';
import { BACKGROUND_JOBS } from '@cooking-assistant/core';
import { withQuery } from '../routes.ts';
import type { ApiClient } from './client.ts';
import { whenDone, WILL_COME_BACK } from './work.ts';

type Asker = Pick<ApiClient, 'ask'>;

/** A model reading a whole web page or photo is slow, and the server may ask it twice. */
const MODEL_LIMIT_MS = 300_000;
const PHOTO_LIMIT_MS = 60_000;
/** What is saved for good is committed to GitHub first. */
export const COMMIT_LIMIT_MS = 60_000;

/** Who uses this device, and who else could be speaking. */
export interface DeviceOwner {
  person: string;
  people: string[];
  /** The picture they chose, if they have. */
  face?: Face;
}

export interface NewPhoto {
  image: JpegImage;
  /** A small copy, for lists. */
  small: JpegImage;
  target: Target;
  cook?: string;
}

const at = (collection: string, id: string, action?: string): string =>
  ['', collection, encodeURIComponent(id), action].filter((part) => part !== undefined).join('/');

const isLong = (job: AssistantJob): boolean => (BACKGROUND_JOBS as readonly string[]).includes(job);

/**
 * A job that takes minutes is done by the Worker in the background, and this waits for it only
 * while the page is open. `onStarted` is told what to ask about by a page that may come back.
 */
export async function askAssistant<J extends AssistantJob>(
  api: Asker,
  request: AssistantRequest<J>,
  onStarted?: (work: string) => void,
): Promise<AssistantReply> {
  const later = isLong(request.job) ? WILL_COME_BACK : undefined;
  const answer = await api.ask<AssistantReply | WorkStarted>(
    ...(['POST', '/assistant', request, MODEL_LIMIT_MS, later] as const),
  );
  if (!('work' in answer)) return answer;
  onStarted?.(answer.work.id);
  return whenDone(api, answer.work.id);
}

export async function getDrafts(api: Asker): Promise<DraftSummary[]> {
  const { drafts } = await api.ask<{ drafts: DraftSummary[] }>('GET', '/drafts');
  return drafts;
}

export const getDraft = (api: Asker, id: string): Promise<Draft> =>
  api.ask('GET', at('drafts', id));

/** Saves the recipe as checked. Answers with the recipe's id. */
export async function confirmDraft(
  api: Asker,
  id: string,
  /** `cooked` is the person's word that they cook it already. */
  draft: DraftContent & { cooked: boolean; revision?: number | undefined },
): Promise<string> {
  const saved = await api.ask<{ id: string }>(
    'POST',
    at('drafts', id, 'confirm'),
    draft,
    COMMIT_LIMIT_MS,
  );
  return saved.id;
}

export const rejectDraft = (api: Asker, id: string): Promise<void> =>
  api.ask('POST', at('drafts', id, 'reject'));

/** Takes back the last change the assistant made to it. */
export const putDraftBack = (api: Asker, id: string, revision?: number): Promise<void> =>
  api.ask('POST', at('drafts', id, 'put-back'), { revision });

/** What proposals are about. With neither, it is every one still waiting. */
export interface ProposalsAbout {
  plan?: string | undefined;
  cook?: string | undefined;
  /** What is still waiting about one recipe. */
  recipe?: string | undefined;
}

export async function getProposals(api: Asker, about: ProposalsAbout = {}): Promise<Proposal[]> {
  const path = withQuery('/proposals', { ...about });
  const { proposals } = await api.ask<{ proposals: Proposal[] }>('GET', path);
  return proposals;
}

export const decideProposal = (
  api: Asker,
  id: string,
  decision: 'accept' | 'reject',
): Promise<void> => api.ask('POST', at('proposals', id, decision), undefined, COMMIT_LIMIT_MS);

/** Makes several changes to recipes in one save: all of them, or none. */
export const acceptTogether = (api: Asker, ids: string[]): Promise<void> =>
  api.ask('POST', '/proposals/accept', { ids }, COMMIT_LIMIT_MS);

/** What a recipe saved from another one is called, and the recipe it starts from. */
export interface NewRecipe {
  recipe: string;
  name: string;
}

/** Saves the changed recipe as a new one and leaves the one it came from alone. Answers its id. */
export async function acceptAsNew(api: Asker, ids: string[], wanted: NewRecipe): Promise<string> {
  const path = '/proposals/accept-as-new';
  const added = await api.ask<{ id: string }>('POST', path, { ids, ...wanted }, COMMIT_LIMIT_MS);
  return added.id;
}

/** Every heart, and everyone who has one to give. */
export const getHeartList = (api: Asker): Promise<HeartList> => api.ask('GET', '/hearts');

/** The meals this household has cooked and kept, newest first. */
export async function getSavedCooks(api: Asker): Promise<SavedCook[]> {
  const { cooks } = await api.ask<{ cooks: SavedCook[] }>('GET', '/cooks/saved');
  return cooks;
}

export const setHeart = (api: Asker, heart: Heart, on: boolean): Promise<void> =>
  api.ask('POST', '/hearts', { ...heart, on });

export const getDeviceOwner = (api: Asker): Promise<DeviceOwner> => api.ask('GET', '/devices/me');

export const getDebrief = (api: Asker, cook: string): Promise<Debrief> =>
  api.ask('GET', at('cooks', cook, 'debrief'));

export const addFeedback = (api: Asker, cook: string, feedback: NewFeedback): Promise<void> =>
  api.ask('POST', at('cooks', cook, 'feedback'), feedback);

export const addNote = (api: Asker, cook: string, note: { by: string; text: string }) =>
  api.ask<undefined>('POST', at('cooks', cook, 'notes'), note);

/** The public record exactly as publishing with the same choice would commit it. */
export function getRecordPreview(
  api: Asker,
  cook: string,
  { notes, feedback, photos }: PublishChoice,
): Promise<RecordPreview> {
  const path = withQuery(at('cooks', cook, 'record-preview'), {
    notes: String(notes),
    feedback: String(feedback),
    photos: photos.join(','),
  });
  return api.ask('GET', path);
}

/** Refused when the record is no longer the one with this fingerprint. */
export const publishCook = (api: Asker, cook: string, choice: PublishRequest) =>
  api.ask<unknown>('POST', at('cooks', cook, 'publish'), choice, COMMIT_LIMIT_MS);

export const addPhoto = (api: Asker, photo: NewPhoto) =>
  api.ask<StoredPhoto>('POST', '/photos', photo, PHOTO_LIMIT_MS);

export const removePhoto = (api: Asker, id: string): Promise<void> =>
  api.ask('DELETE', at('photos', id));
