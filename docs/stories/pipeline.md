# Story: the pipeline and toolchain

Status: not started. This is the first thing built. Sam decided on 28 Dec 2026 that an agent writes every workflow, including the deploy workflow, and that the pipeline follows the Cartref rules restated in `docs/development-rules.md`. Sam still merges every change under `.github/workflows`.

## Toolchain (Proposed by Claude, 28 Dec 2026; put to Sam the same day)

| Job | Choice | Why |
|---|---|---|
| Language | TypeScript, `strict` | One set of types across the site, the Worker and the shared core. |
| Runtime and packages | Node, current long-term release, pinned in `.nvmrc`; npm with a committed lockfile | Nothing extra to install on a runner. |
| Layout | npm workspaces: `packages/core`, `packages/site`, `packages/worker` | The split by job in spec section 2, rule 9, made physical. Core cannot import from the others. |
| Site | Vite and Preact, built to static files | Components for reuse, small download, no server needed; the Worker serves them as static files. |
| Styles | Plain CSS with variables generated from `docs/design-system/tokens.json` | No colour, size or spacing typed by hand in a screen. |
| Worker | Cloudflare Workers, Wrangler, a Durable Object per cook with WebSockets | The live cook needs one place that holds state and wakes for alarms. |
| Schema validation | JSON Schema, with validators compiled at build time | Workers forbid generating code at run time, which the usual validator does by default. |
| Unit, contract and Worker tests | Vitest, with Cloudflare's Workers test pool | Runs Worker code in the real runtime locally. No account or secret needed. |
| Browser tests | Playwright, at phone, iPad landscape and HomeView sizes | One suite for the three layouts. |
| Accessibility | axe, run inside the Playwright tests | |
| Lint and format | ESLint with typescript-eslint, Prettier | |
| Secret scan | gitleaks | |
| App frame | Swift and SwiftUI, one `WKWebView`, in `app/`; Swift Package Manager; XCTest | As little native code as will do the four native jobs. |
| Notifications | Local notifications and Apple's push service, sent from the Worker behind one adapter | |
| Sign-in for the voice connector | An OAuth 2.1 provider library for Workers | **Unverified.** Choose from current Cloudflare and MCP documentation when building it. |

Check the current version and documentation of each before installing. Record any change of choice in `docs/decisions.md`.

## Runners and cost

The repository is public, so GitHub's standard hosted runners are free (rule 15.3). Use `ubuntu-latest` for everything except the Swift frame, which needs `macos-latest`. Mac runners are also free on a public repository (checked 28 Dec 2026). Never register or use a self-hosted runner here; that includes the machine in Sam's house.

## Workflows to write

Two pull requests. First the scaffold: workspaces, one trivial test in each package, lint, and every check as an npm script that runs locally. Then one pull request containing only workflow files, which call those scripts, for Sam to merge.

| Workflow | Runs on | Does |
|---|---|---|
| `checks.yml` | every pull request, pushes to `main`, nightly | Works out which checks the changed paths need (`docs/test-plan.md` section 5) and runs them. Nightly runs everything. Reads no secrets. |
| `merge-when-green.yml` | pull requests from `claude/` and `codex/` branches | Turns on GitHub's automatic merge (squash) once the pull request is ready. Refuses drafts, forks, and any pull request touching `.github/workflows`. Refuses a pull request touching a path in `docs/review-paths.json` until a comment `9.1 PASS <head commit>` naming the exact head commit exists from an account with write access (rule 9.5, D62). |
| `app-checks.yml` | pull requests and pushes to `main` that change `app/**` | Builds the frame for the simulator and runs its unit tests on a Mac runner, unsigned. Reads no secrets. |
| `deploy.yml` | pushes to `main`, and a request from the data repository after new data | Builds the site, generates the recipe pages from the data repository, and deploys the Worker with the site as its static files, using Wrangler. Reads `CLOUDFLARE_API_TOKEN` from a GitHub Environment named `production` that only `main` may use. |

Rules for every workflow:

- Least permissions, stated at the top of each file. `checks.yml` gets `contents: read` only.
- Never `pull_request_target`. Nothing that reads a secret runs on a pull request.
- Third-party actions pinned to a full commit, not a tag.
- A queued, cancelled or unavailable check blocks the merge (rule 4.3).
- **Unverified, check GitHub's documentation when building:** a merge performed with the built-in token may not start workflows that run on a push to `main`. If so, have the merge workflow start the deploys directly (`workflow_run` or `workflow_call`), and prove a merged change deploys.
- A test in `checks.yml` fails if any pattern in `docs/review-paths.json` matches no file, once the area it names exists.
- `9.1 PASS` counts only from accounts with write access to the repository, never from an outside commenter. Agents here act through Sam's account, so this gate proves that a review was recorded for the exact commit, not who did it; the pull request must link the reviewer's findings (D62, Proposed; Sam had no preference).
- `deploy.yml` applies database migrations from `packages/worker/migrations/` before deploying.

## Releasing the app

Signing and upload to TestFlight read Apple signing secrets, so rule 3.5 applies in full: an agent does not write or edit that workflow, not even on a branch. Open an issue for Sam describing what is needed (build `app/`, sign, upload, on a tag or a manual run from `main`), and he adds it using the pattern from his other apps. Sam's exception for the Cloudflare deploy workflow (D49) does not extend to signing.

A new build is needed only when `app/**` changes, and at least every 90 days because TestFlight builds expire. Put the expiry date in `docs/secrets-and-keys.md` beside the signing entries so it is not a surprise.

## Settings only Sam can make

Listed here so the workflow pull request can name them. An agent does not change repository settings.

1. Protect `main`: require a pull request, require the `checks` status, block force pushes.
2. Allow automatic merge. Set squash as the only merge method.
3. Create the public data repository and a token for the Worker limited to its contents.
4. Create the `production` environment, restrict it to `main`, and put `CLOUDFLARE_API_TOKEN` in it. The token is scoped to editing this one Worker.
5a. In his Apple developer account: the app's identifier with push notifications enabled, a push key for the Worker, the TestFlight app, and Laura as a tester.
6. Create the Cloudflare resources and Worker secrets in `docs/secrets-and-keys.md`.

## Data commits

Confirmed recipes, menus, finished cook records and photos are committed by the Worker to a separate data repository (D61, `interfaces.md` section 7). Nothing but the pipeline ever writes to this repository's `main`, so rule 3 has no exception here. Plans and live cooks are private and are not committed anywhere.

## Until this exists

There is no gate. Open the pull request, run every check locally, report results by kind (rule 6), and ask Sam to merge.

## Done means

- A pull request that breaks a test cannot merge. Prove it with one that does.
- A pull request from a fork, a draft, and one touching a workflow are each refused by the automatic merge. Prove each.
- A merged change to the site or the Worker is deployed. Record how long each takes.
- `docs/secrets-and-keys.md` lists `CLOUDFLARE_API_TOKEN` with its real creation date.
- `CLAUDE.md` no longer says the pipeline does not exist.
