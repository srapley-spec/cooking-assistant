/**
 * Tells Apple which app belongs to this site. Without it passkeys do not work in the app, and an
 * invite opens in Safari instead.
 */
import type { Env } from '../env.ts';

export const APP_ASSOCIATION_PATH = '/.well-known/apple-app-site-association';

/** The addresses that open in the app. Every other link to the site stays in the browser. */
const INVITES = '/join/*';

/** Both parts are public in any case: Apple prints them in every copy of the app. */
export function appAssociation({ APNS_TEAM_ID: team, APNS_TOPIC: bundle }: Env): Response {
  if (!team || !bundle) return new Response(null, { status: 404 });
  const app = `${team}.${bundle}`;
  return Response.json({
    webcredentials: { apps: [app] },
    applinks: { details: [{ appIDs: [app], components: [{ '/': INVITES }] }] },
  });
}
