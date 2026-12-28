import { API_PREFIX, handleApi } from './api/router.ts';
import { fromThrown } from './api/respond.ts';
import type { Env } from './env.ts';
import { handleVoice, isVoicePath } from './mcp/index.ts';

export { CookObject } from './live/cook-object.ts';

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    if (pathname.startsWith(API_PREFIX)) return handleApi(request, env);
    if (!isVoicePath(pathname)) return env.ASSETS.fetch(request);
    try {
      return await handleVoice(request, env, ctx);
    } catch (thrown) {
      return fromThrown(thrown);
    }
  },
} satisfies ExportedHandler<Env>;
