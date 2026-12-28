import { API_PREFIX, handleApi } from './api/router.ts';
import type { Env } from './env.ts';

export { CookObject } from './live/cook-object.ts';

export default {
  fetch(request, env) {
    const { pathname } = new URL(request.url);
    return pathname.startsWith(API_PREFIX) ? handleApi(request, env) : env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
