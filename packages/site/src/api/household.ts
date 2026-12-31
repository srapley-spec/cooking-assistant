/** What Home needs to know about this household, gathered from several requests at once. */
import type { Face, HeartList, Plan, UnpublishedCook } from '@cooking-assistant/core';
import {
  getDeviceOwner,
  getDrafts,
  getHeartList,
  getProposals,
  getUnpublishedCooks,
} from './assistant.ts';
import { NO_HEARTS } from '../household/heart-views.ts';
import { getUnfinished } from './work.ts';
import type { ApiClient } from './client.ts';
import { getPlans } from './plans.ts';

export interface Household {
  /** Who mainly uses this device. Null if that could not be fetched. */
  person: string | null;
  /** The picture that person chose. */
  face: Face | null;
  /** The cook under way. */
  cook: string | null;
  plans: Plan[];
  draftsToCheck: number;
  /** Recipes and changes the assistant is still working on. */
  beingMade: number;
  /** Those it could not make, which nobody has dismissed. */
  notMade: number;
  proposedChanges: number;
  hearts: HeartList;
  /** Finished, with no public record yet. Newest first. */
  unpublished: UnpublishedCook[];
  /** Something could not be fetched, so an empty list may not mean there is nothing. */
  incomplete: boolean;
}

export async function getHousehold(api: ApiClient): Promise<Household> {
  let incomplete = false;
  /** One request failing must not hide what the others found. */
  const orElse = <T>(request: Promise<T>, missing: T): Promise<T> =>
    request.catch(() => {
      incomplete = true;
      return missing;
    });

  const [owner, cook, plans, drafts, proposals, hearts, unpublished, work] = await Promise.all([
    orElse(getDeviceOwner(api), null),
    orElse(api.activeCook(), null),
    orElse(getPlans(api), []),
    orElse(getDrafts(api), []),
    orElse(getProposals(api), []),
    orElse(getHeartList(api), NO_HEARTS),
    orElse(getUnpublishedCooks(api), []),
    orElse(getUnfinished(api), []),
  ]);
  return {
    person: owner?.person ?? null,
    face: owner?.face ?? null,
    cook,
    plans: plans.map(({ plan }) => plan),
    draftsToCheck: drafts.length,
    beingMade: work.filter(({ state }) => state === 'working').length,
    notMade: work.filter(({ state }) => state === 'failed').length,
    proposedChanges: proposals.filter(({ status }) => status === 'waiting').length,
    hearts,
    unpublished,
    incomplete,
  };
}
