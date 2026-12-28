import type { Problem } from '../problem.ts';
import type { Coming, Household } from '../types.ts';

/** One person at the table. Only the ids that things can be said about are kept. */
export interface Eater {
  /** `null` for someone who is counted but not listed by name. */
  personId: string | null;
  groupIds: string[];
}

/** Everyone at the table, each once, with every group they belong to. */
export function eatersOf({ ids, others }: Coming, { people, groups }: Household): Eater[] {
  const invited = groups.filter(({ id }) => ids.includes(id));
  const named = people.filter(
    ({ id }) => ids.includes(id) || invited.some(({ members }) => members.includes(id)),
  );
  return [
    ...named.map(({ id }) => ({
      personId: id,
      groupIds: groups.filter(({ members }) => members.includes(id)).map((group) => group.id),
    })),
    ...invited.flatMap(({ id, others: unnamed = 0 }) =>
      Array.from({ length: unnamed }, () => ({ personId: null, groupIds: [id] })),
    ),
    ...Array.from({ length: others }, () => ({ personId: null, groupIds: [] })),
  ];
}

/** Why a list of who is coming cannot be used. */
export function comingProblems(coming: Coming, household: Household): Problem[] {
  const known = new Set([...household.people, ...household.groups].map(({ id }) => id));
  const lost = coming.ids
    .filter((id) => !known.has(id))
    .map((id) => ({ path: 'ids', message: `there is nobody called "${id}"` }));
  if (lost.length > 0) return lost;
  return eatersOf(coming, household).length > 0
    ? []
    : [{ path: '', message: 'nobody is coming yet' }];
}

/** Whether something said about a person or a group is about this eater. */
export const isAbout = (who: string, { personId, groupIds }: Eater): boolean =>
  who === personId || groupIds.includes(who);
