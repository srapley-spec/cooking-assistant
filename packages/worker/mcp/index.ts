/** The voice connector: its sign-in, and the tools behind it (docs/interfaces.md section 3). */
import {
  getOAuthApi,
  insufficientScope,
  OAuthProvider,
  type OAuthProviderOptions,
  type OAuthResourceContext,
} from '@cloudflare/workers-oauth-provider';
import { createMcpHandler } from '@modelcontextprotocol/server';
import { ApiError } from '../api/api-error.ts';
import { errorResponse } from '../api/respond.ts';
import assistant from '../config/assistant.json';
import voice from '../config/voice.json';
import type { Env } from '../env.ts';
import { authorize, type AssistantAccess } from './authorize.ts';
import { voiceServer } from './tools.ts';

const PATHS = [voice.resourcePath, voice.authorizePath, voice.tokenPath];

export function isVoicePath(pathname: string): boolean {
  return PATHS.includes(pathname) || pathname.startsWith('/.well-known/oauth-');
}

const tools: ExportedHandler<Env> & Required<Pick<ExportedHandler<Env>, 'fetch'>> = {
  async fetch(request, env, ctx) {
    const { auth, props } = ctx as unknown as OAuthResourceContext<AssistantAccess>;
    if (!auth.scope.includes(voice.scope)) return insufficientScope(auth, [voice.scope]);
    const handler = createMcpHandler(() => voiceServer({ env, person: props.person }), {
      // As much as a photo sent from the app may be.
      maxRequestBodySize: assistant.maxBodyBytes,
      onerror: (error) => console.warn('Voice connector', error.name),
    });
    return handler.fetch(request);
  },
};

const pages: ExportedHandler<Env> & Required<Pick<ExportedHandler<Env>, 'fetch'>> = {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === voice.authorizePath && env.OAUTH_PROVIDER) {
      return authorize(request, env, env.OAUTH_PROVIDER);
    }
    return errorResponse('not-found', 'Nothing is served at this address.');
  },
};

/**
 * Assistants identify themselves by a page on their own domain. Open registration stays off:
 * it would let anyone write to the store, and neither Claude nor ChatGPT needs it.
 */
function options(origin: string): OAuthProviderOptions<Env> {
  return {
    apiRoute: voice.resourcePath,
    apiHandler: tools,
    defaultHandler: pages,
    authorizeEndpoint: voice.authorizePath,
    tokenEndpoint: voice.tokenPath,
    scopesSupported: [voice.scope, 'offline_access'],
    requiredScopes: [voice.scope],
    clientIdMetadataDocumentEnabled: true,
    resourceMetadata: {
      resource: `${origin}${voice.resourcePath}`,
      authorization_servers: [origin],
    },
  };
}

function originOf(env: Env): string {
  if (!env.PUBLIC_ORIGIN) throw new ApiError('unavailable', 'The connector is not set up yet.');
  return env.PUBLIC_ORIGIN;
}

/** For listing and removing connected assistants from the app. */
export const connectorApi = (env: Env) => getOAuthApi(options(originOf(env)), env);

let provider: { origin: string; handler: OAuthProvider<Env> } | undefined;

export function handleVoice(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const origin = originOf(env);
  if (provider?.origin !== origin) {
    provider = { origin, handler: new OAuthProvider(options(origin)) };
  }
  return provider.handler.fetch(request, env, ctx);
}
