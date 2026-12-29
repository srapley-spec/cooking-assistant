import { repeated } from '../lookup.ts';
import type { Problem } from '../problem.ts';
import type { Household } from '../types.ts';

const twice = (path: string, ids: string[]): Problem[] =>
  repeated(ids).map((id) => ({ path, message: `"${id}" is used more than once` }));

const idsOf = (items: readonly { id: string }[]) => items.map(({ id }) => id);

/** Every id means one thing, and everything said about someone is about someone listed. */
export function householdIsClear({ people, groups, preferences, needs }: Household): Problem[] {
  const listed = new Set(idsOf(people));
  const known = new Set([...listed, ...idsOf(groups)]);
  const unknownWho = (path: string, items: readonly { who: string }[]) =>
    items.flatMap(({ who }, index) =>
      known.has(who)
        ? []
        : [{ path: `${path}/${index}/who`, message: `there is nobody called "${who}"` }],
    );
  return [
    ...twice('people', [...idsOf(people), ...idsOf(groups)]),
    ...twice('preferences', idsOf(preferences)),
    ...twice('needs', idsOf(needs)),
    ...groups.flatMap(({ members }, index) =>
      members
        .filter((member) => !listed.has(member))
        .map((member) => ({
          path: `groups/${index}/members`,
          message: `there is no person "${member}"`,
        })),
    ),
    ...unknownWho('preferences', preferences),
    ...unknownWho('needs', needs),
  ];
}
