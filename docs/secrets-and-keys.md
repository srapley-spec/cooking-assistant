# Secrets and keys

Names only, never values (development rule 12.6). Sam enters every value himself. Any pull request that adds, renames, stops using or changes how a secret is used updates this file in the same pull request.

These are the ones the design needs. "Not created" marks those that do not exist yet.

| Name | What it is | Where it lives | Used by | Last changed | Expires | How to rotate | What fails when wrong |
|---|---|---|---|---|---|---|---|
| `HOUSEHOLD_CODE` | The code typed once into each device to sign it in; the device then holds its own token, not the code. Lets a device write, read private data and use the assistant | Worker secret; typed into each device by Sam | Worker auth | 29 Dec 2026 | none | At least 20 random characters. Set a new value; devices already signed in stay signed in, so also remove any you no longer trust | Nobody can sign in a new device or voice assistant |
| `MODEL_API_KEY` | Key for Claude, from the Anthropic console (D110) | Worker secret | `packages/worker/adapters/claude.ts` | 29 Dec 2026 | per provider | New key at the provider; update the secret | In-app assistant returns unavailable. With no key at all it gives marked examples |
| `MODEL_API_KEY_CHECKS` | A second key for Claude, only for the checks that ask the real model. Its own key in its own workspace at the provider, with a monthly spend limit of $5. Never the app's key | GitHub Actions secret in the `assistant-checks` environment, which only `main` can use | `.github/workflows/real-assistant.yml`, `tools/real-assistant/run.ts` | not created | per provider | New key in the same workspace; update the secret | The real-assistant run fails. Nothing in the app changes |
| `GITHUB_DATA_TOKEN` | Fine-grained token limited to the contents of the separate data repository (D61). It must have no access to this repository | Worker secret | `packages/worker/adapters/github.ts` | 29 Dec 2026 | 29 Dec 2027 | New fine-grained token; update the secret | Confirmed data is not saved to the data repository |
| `HA_INGEST_SECRET` | What Home Assistant presents when pushing readings and fetching the sentence to speak and oven orders | Worker secret; Home Assistant's secrets | The six house endpoints only (`interfaces.md` section 4) | 31 Dec 2026 | none | New value in both places | No live readings; no speaker fallback; ovens cannot be set from the app |
| `HA_NUDGE_URL` | The Home Assistant Cloud webhook address the Worker calls with an empty body | Worker secret | Speaker fallback | not created | none | Recreate the webhook; update the secret | No speaker fallback |
| `APNS_KEY`, `APNS_KEY_ID`, `APNS_TEAM_ID` | Apple push key and its identifiers. The key works for this app only, and for released builds only, which includes TestFlight | Worker secrets | `adapters/push` | 29 Dec 2026 | none | New key in the Apple developer account; update the secrets | No pushed notifications; local ones still fire |
| `APP_STORE_CONNECT_KEY` | An App Store Connect team key with the Admin role (D311). It can act on the whole Apple team, not only this app | GitHub Actions secret in the `app-release` environment, which only `main` can use | The upload step of the `release-app` workflow (merged by Sam) | 29 Dec 2026 | none; each TestFlight build expires 90 days after its upload (build 1: 29 Mar 2027) | Revoke it in App Store Connect under Users and Access, Integrations. Make a new team key, update the secret and `APP_STORE_CONNECT_KEY_ID` | No new app builds; installed ones still work |
| `CLOUDFLARE_API_TOKEN` | Deploys the Worker and applies database migrations. Made before the Worker existed, so it could not be limited to it; to be replaced by one that is | GitHub Actions secret in the `production` environment, which only `main` can use | Deploy workflow (merged by Sam) | 29 Dec 2026 | 29 Dec 2027 | New token; update the secret | Worker deploy fails |

## Change log

1 Jan 2027: the `real-assistant` workflow reads `MODEL_API_KEY_CHECKS`. It has not been created.

29 Dec 2026: Sam created every secret above that has a date. Signing in, deploying and the upload to TestFlight have worked with them. Saving to the data repository, the model key and pushes are not proven yet.

29 Dec 2026: the `release-app` workflow reads `APP_STORE_CONNECT_KEY`.

29 Dec 2026: the Worker now reads `MODEL_API_KEY` to ask Claude. It has not been created.

28 Dec 2026: the Worker now reads `GITHUB_DATA_TOKEN` to save recipes, menus, cook records and photos. It has not been created. It needs "Contents: read and write" on the data repository and nothing else. `MODEL_API_KEY` is still not read by anything: no provider is chosen.

28 Dec 2026: the Worker now reads `HOUSEHOLD_CODE`, `HA_INGEST_SECRET`, `HA_NUDGE_URL`, `APNS_KEY`, `APNS_KEY_ID` and `APNS_TEAM_ID`. None has been created. `MCP_SIGNING_KEY` is no longer needed: the sign-in library keeps hashed tokens instead of signing them.

29 Dec 2026: `APNS_TEAM_ID` is now also used, with `APNS_TOPIC`, to tell Apple which app may use this site's passkeys, so the Worker publishes it at `/.well-known/apple-app-site-association`. That gives nothing away: Apple prints a team's identifier in every copy of its apps. Passkeys need no new secret. `PUBLIC_ORIGIN` decides which address they belong to.

Settings that are not secrets: `PUBLIC_ORIGIN` (the app's own address), `DATA_REPOSITORY` (the data repository, as `owner/name`) and `APNS_TOPIC` (the app's bundle identifier), all variables of the Worker.

Variables of the `app-release` environment, also not secret: `APP_STORE_CONNECT_KEY_ID` and `APP_STORE_CONNECT_ISSUER_ID` (which key it is), `APPLE_TEAM_ID`, `APP_BUNDLE_IDENTIFIER` and `SITE_HOST`.
