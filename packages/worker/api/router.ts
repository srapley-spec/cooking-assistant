import { authorise } from '../auth/access.ts';
import type { Env } from '../env.ts';
import type { Device } from '../store/devices.ts';
import { ApiError } from './api-error.ts';
import { readBody } from './body.ts';
import { fromThrown } from './respond.ts';
import { matchPath, type Route } from './route.ts';
import { ROUTES } from './routes.ts';

export const API_PREFIX = '/api/';
const BASE = '/api/v1';

function find(method: string, pathname: string): { route: Route; params: Map<string, string> } {
  const path = pathname.startsWith(`${BASE}/`) ? pathname.slice(BASE.length) : '';
  for (const route of ROUTES) {
    const params = route.method === method ? matchPath(route.path, path) : null;
    if (params) return { route, params };
  }
  throw new ApiError('not-found', 'Nothing is served at this address.');
}

async function answer(request: Request, env: Env): Promise<Response> {
  const { route, params } = find(request.method, new URL(request.url).pathname);
  const device = await authorise(route.access, request, env);
  // Read only after the caller is known, so a stranger cannot make the Worker parse anything.
  const body = route.shape ? await readBody(request, route.shape, route.maxBodyBytes) : undefined;
  return route.handle({
    request,
    env,
    body: body as never,
    param: (name) => params.get(name) ?? '',
    get device(): Device {
      if (!device) throw new Error('This route has no device');
      return device;
    },
  });
}

export async function handleApi(request: Request, env: Env): Promise<Response> {
  try {
    return await answer(request, env);
  } catch (thrown) {
    return fromThrown(thrown);
  }
}
