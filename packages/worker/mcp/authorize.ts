/** Signing an assistant in: show who is asking, check the household code, hand over access. */
import {
  AuthorizationError,
  CimdFetchError,
  type OAuthHelpers,
} from '@cloudflare/workers-oauth-provider';
import { ApiError } from '../api/api-error.ts';
import { PEOPLE, SHARED } from '../api/shapes.ts';
import { callerAddress, checkHouseholdCode } from '../auth/household-code.ts';
import voice from '../config/voice.json';
import type { Env } from '../env.ts';
import { consentPage, problemPage } from './consent-page.ts';

/** Kept with the access, and given back with every request it makes. */
export interface AssistantAccess {
  person: string;
}

function html(body: string, status: number, headers = new Headers()): Response {
  headers.set('Content-Type', 'text/html; charset=utf-8');
  headers.set('Cache-Control', 'no-store');
  return new Response(body, { status, headers });
}

function redirect(headers: Headers, to?: string): Response {
  if (to) headers.set('Location', to);
  return new Response(null, { status: 302, headers });
}

async function show(request: Request, oauth: OAuthHelpers): Promise<Response> {
  const asked = await oauth.parseAuthRequest(request);
  const details = await oauth.describeConsent(asked);
  const { handle, headers } = await oauth.beginConsent(asked);
  return html(consentPage(details, handle), 200, headers);
}

async function decide(request: Request, env: Env, oauth: OAuthHelpers): Promise<Response> {
  const form = await request.formData();
  const field = (name: string) => {
    const value = form.get(name);
    return typeof value === 'string' ? value : '';
  };
  if (field('decision') !== 'allow') {
    return redirect((await oauth.denyConsent(request, field('handle'))).headers);
  }
  const person = field('person');
  if (!PEOPLE.includes(person) || person === SHARED)
    throw new ApiError('invalid', 'Say who you are.');
  await checkHouseholdCode(env, field('code'), callerAddress(request));
  const approved = await oauth.approveConsent(request, field('handle'), { scope: [voice.scope] });
  const { redirectTo } = await oauth.completeAuthorization({
    request: approved.request,
    userId: person,
    metadata: { client: approved.request.clientId },
    scope: approved.request.scope,
    props: { person } satisfies AssistantAccess,
  });
  return redirect(approved.headers, redirectTo);
}

export async function authorize(request: Request, env: Env, oauth: OAuthHelpers) {
  try {
    if (request.method === 'GET') return await show(request, oauth);
    if (request.method === 'POST') return await decide(request, env, oauth);
    return html(problemPage('This page cannot do that.'), 405);
  } catch (thrown) {
    // Only an address the library has checked is ever redirected to.
    if (thrown instanceof AuthorizationError && thrown.redirectTo) {
      return Response.redirect(thrown.redirectTo, 302);
    }
    if (thrown instanceof AuthorizationError) return html(problemPage(thrown.description), 400);
    if (thrown instanceof CimdFetchError) {
      return html(problemPage('That app could not be checked.'), 400);
    }
    if (thrown instanceof ApiError) {
      return html(problemPage(thrown.message), thrown.code === 'rate-limited' ? 429 : 403);
    }
    throw thrown;
  }
}
