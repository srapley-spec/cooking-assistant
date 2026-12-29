/** Matches a list of ids sent as one JSON value, because a statement takes only so many. */
export const LISTED = 'IN (SELECT value FROM json_each(?1))';
