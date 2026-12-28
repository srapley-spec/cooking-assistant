/** What Home needs to know about this household, gathered from several requests at once. */
import type { Heart, Plan } from '@cooking-assistant/core';
import type { ApiClient } from './client.ts';

export interface Household {
  /** The cook under way. */
  cook: string | null;
  plans: Plan[];
  draftsToCheck: number;
  proposedChanges: number;
  hearts: Heart[];
  /** Something could not be fetched, so an empty list may not mean there is nothing. */
  incomplete: boolean;
}

const WAITING = 'waiting';

export async function getHousehold(api: ApiClient): Promise<Household> {
  let incomplete = false;
  /** One request failing must not hide what the others found. */
  const orElse = <T>(request: Promise<T>, missing: T): Promise<T> =>
    request.catch(() => {
      incomplete = true;
      return missing;
    });

  const [cook, { plans }, { drafts }, { proposals }, { hearts }] = await Promise.all([
    orElse(api.activeCook(), null),
    orElse(api.ask<{ plans: { plan: Plan }[] }>('GET', '/plans'), { plans: [] }),
    orElse(api.ask<{ drafts: unknown[] }>('GET', '/drafts'), { drafts: [] }),
    orElse(api.ask<{ proposals: { status: string }[] }>('GET', '/proposals'), { proposals: [] }),
    orElse(api.ask<{ hearts: Heart[] }>('GET', '/hearts'), { hearts: [] }),
  ]);
  return {
    cook,
    plans: plans.map(({ plan }) => plan),
    draftsToCheck: drafts.length,
    proposedChanges: proposals.filter(({ status }) => status === WAITING).length,
    hearts,
    incomplete,
  };
}
