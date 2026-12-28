import { errorResponse } from './respond.ts';

export const API_PREFIX = '/api/';

/** No endpoint exists yet: docs/stories/slice-1.md item 3 adds the first. */
export function handleApi(pathname: string): Response {
  return errorResponse('not-found', `Nothing is served at ${pathname}`);
}
