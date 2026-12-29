/** Tells Apple which app may use this site's passkeys. Without it they do not work in the app. */
import type { Env } from '../env.ts';

export const APP_ASSOCIATION_PATH = '/.well-known/apple-app-site-association';

/** Both parts are public in any case: Apple prints them in every copy of the app. */
export function appAssociation({ APNS_TEAM_ID: team, APNS_TOPIC: bundle }: Env): Response {
  if (!team || !bundle) return new Response(null, { status: 404 });
  return Response.json({ webcredentials: { apps: [`${team}.${bundle}`] } });
}
