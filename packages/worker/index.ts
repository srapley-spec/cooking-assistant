import { API_PREFIX, handleApi } from './api/router.ts';
import type { Env } from './env.ts';

export default {
  fetch(request, env) {
    const { pathname } = new URL(request.url);
    return pathname.startsWith(API_PREFIX) ? handleApi(pathname) : env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
