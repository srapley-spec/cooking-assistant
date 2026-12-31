import type { OAuthHelpers } from '@cloudflare/workers-oauth-provider';
import type { WorkObject } from './assistant/work-object.ts';
import type { CookObject } from './live/cook-object.ts';

/** Bindings are in wrangler.jsonc. Secrets are listed by name in docs/secrets-and-keys.md. */
export interface Env {
  ASSETS: Fetcher;
  DB: D1Database;
  COOKS: DurableObjectNamespace<CookObject>;
  /** One object for each thing the assistant does in the background. Without it, the person waits. */
  WORK?: DurableObjectNamespace<WorkObject>;
  OAUTH_KV: KVNamespace;
  OAUTH_PROVIDER?: OAuthHelpers;

  /** The app's own address, for example https://cook.example.test. The voice sign-in needs it. */
  PUBLIC_ORIGIN?: string;
  /** The app's bundle identifier, which Apple calls the topic. */
  APNS_TOPIC?: string;

  /** Where recipes, menus and finished cooks are kept, as owner/name. */
  DATA_REPOSITORY?: string;

  // Secrets, each entered by Sam. Until one exists, what needs it answers "unavailable".
  HOUSEHOLD_CODE?: string;
  HA_INGEST_SECRET?: string;
  HA_NUDGE_URL?: string;
  APNS_KEY?: string;
  APNS_KEY_ID?: string;
  APNS_TEAM_ID?: string;
  /** May write to the data repository's contents, and to nothing else. */
  GITHUB_DATA_TOKEN?: string;
  /** Without it the assistant gives made-up examples. */
  MODEL_API_KEY?: string;
}
