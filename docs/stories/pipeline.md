# Story: the pipeline and toolchain

Status, 29 Dec 2026: the checks, the merging and the deploying are live. The first deploy was at 09:24 that day. "Done means" says what is proven. Sam decided on 28 Dec 2026 that an agent writes every workflow, including the deploy workflow, and that the pipeline follows the Cartref rules restated in `docs/development-rules.md`. Sam still merges every change under `.github/workflows`.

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
| Unit, contract and Worker tests | Vitest, with `@cloudflare/vitest-plugin` (the new name of the Workers test pool) | Runs Worker code in the real runtime locally. No account or secret needed. |
| Browser tests | Playwright, at phone, iPad landscape and HomeView sizes | One suite for the three layouts. |
| Accessibility | axe, run inside the Playwright tests | |
| Lint and format | ESLint with typescript-eslint, Prettier | |
| Secret scan | gitleaks | |
| App frame | Swift and SwiftUI, one `WKWebView`, in `app/`; Swift Package Manager; XCTest | As little native code as will do the four native jobs. |
| Notifications | Local notifications and Apple's push service, sent from the Worker behind one adapter | |
| Sign-in for the voice connector | An OAuth 2.1 provider library for Workers | **Unverified.** Choose from current Cloudflare and MCP documentation when building it. |

Check the current version and documentation of each before installing. Record any change of choice in `docs/decisions.md`.

## Runners and cost

The repository is public, so GitHub's standard hosted runners are free (rule 15.3). Use `ubuntu-latest` for everything except the Swift frame, which uses `macos-26-intel` (D313). Mac runners are also free on a public repository (checked 28 Dec 2026). Never register or use a self-hosted runner here; that includes the machine in Sam's house.

## Workflows to write

One pull request holds the scaffold, the checks and the workflows, so that Sam merges once (D64). The checks are npm scripts that run the same way locally; `tools/README.md` describes them. The workflows only call those scripts.

| Workflow | Runs on | Does |
|---|---|---|
| `checks.yml` | every pull request, pushes to `main`, nightly, after each merge | On a pull request, runs the checks the changed paths need (`tools/config/checks.json`, from `docs/test-plan.md` section 5; a path with no rule needs all of them). Otherwise runs everything. On `main` it then starts `merge-when-green`, and `deploy` too if it passed, and `real-assistant` if it passed and the merge changed the assistant's instructions. Reads no secrets. |
| `merge-when-green.yml` | when `checks` or `app-checks` finishes, on a comment containing `9.1 `, and twice an hour in case one was missed | Looks at every open pull request, oldest first, and merges the first that is ready, with a merge commit, at the exact commit that was checked. The rules are below. Says why it is waiting in a `merge-when-green` status on the pull request. If GitHub dropped a check on `main` before it had a machine, starts it again, up to `startsPerCommit` times (`tools/config/merge.json`). |
| `real-assistant.yml` | on `main`, when the assistant's instructions change, and when started by hand | Asks the real model to write a recipe for each kind of meal and judges it (`real-assistant-checks.md`). Never spends past the cap in `tests/real-assistant/budget.json`. Reads `MODEL_API_KEY_CHECKS` from the `assistant-checks` environment. Holds up nothing. Does nothing until the repository variable `REAL_ASSISTANT_ENABLED` is `true`. |
| `app-checks.yml` | changes to `app/**` or `tests/contracts/**`, nightly | When the app itself changed, on a pull request that says `Mends main:`, and nightly, runs `bash app/check.sh` on a Mac runner, unsigned. When only the contracts changed, tests the frame's own package (`app/FrameKit`) on Linux instead, because GitHub is short of Mac machines (D230). On `main` it then starts `merge-when-green`. Reads no secrets. |
| `release-app.yml` | started by hand | Sends the app to TestFlight. See "Releasing the app". Reads `APP_STORE_CONNECT_KEY` from the `app-release` environment. |
| `data-changed.yml` | asked for every ten minutes, but GitHub runs it far less often (below), and by hand | Starts `deploy` if the data repository has been pushed to since the last deploy began. One push gets one deploy, even if that deploy failed, so bad data is not tried for ever. Reads no secrets. Does nothing until `DEPLOY_ENABLED` is `true` and `DATA_REPOSITORY` is set. GitHub turns every schedule off after 60 days without activity in this repository; then somebody turns each workflow on again under Actions. |
| `deploy.yml` | when `checks` passes on `main`, and when `data-changed` finds new data | Deploys the newest commit of `main` that has passed `checks` at least once, so a deploy never goes back to an older one. That may be one or two behind the newest, because the next merge can land before the deploy starts. Refuses while `tools/config/compatibility.json` lists anything as not in use. Fetches the data repository, builds the site from it and runs `npm run deploy`, which deploys the Worker with the site as its static files. Reads `CLOUDFLARE_API_TOKEN` from the `production` environment. Does nothing until the repository variable `DEPLOY_ENABLED` is `true`. |

### When a pull request merges

All of these, decided by `tools/merge/decide.ts`:

- It is not a draft or from a fork, is aimed at `main`, its branch starts with `claude/` or `codex/`, and it changes none of the pipeline's own rules: `.github/`, `tools/merge/`, `tools/deploy/` and the files they load (`neverMerges` in `tools/config/merge.json`). Sam merges those.
- Every required check has finished and passed on its latest commit. A skipped, cancelled or missing check is not a pass.
- `main` itself is green at its latest commit. After each merge `main` is tested in full before the next one lands, so two changes that pass alone but fail together stop the queue instead of piling up. The one exception is its repair: a pull request with `Mends main: <what>` on a line of its description has every check run on it, and may merge onto a failing `main` if it already holds `main`'s newest commit and passes the check that failed. What lands is then exactly what was tested. It is reviewed like any other.
- It has no conflict with `main`.
- If it changes anything that `docs/review-paths.json` does not exempt, which is all code, the latest review verdict is a comment starting `9.1 PASS <full commit>` for its latest commit, from an account that can write to the repository. A later `9.1 CHANGES NEEDED` holds it.

The merge workflow always runs its file and scripts from `main`, so a pull request cannot change the rules it is judged by. It does the merge itself and does not use GitHub's automatic merge: GitHub's documentation says events caused by the built-in token start no workflows except `workflow_dispatch` and `repository_dispatch`, so an automatic merge would never deploy. Doing the merge itself lets it start `checks` and `app-checks` on `main` straight after (D65).

Rules for every workflow:

- Least permissions, stated at the top of each file. `checks.yml` gets `contents: read` only, except the small job that starts the next workflow on `main`, which never runs on a pull request.
- Never `pull_request_target`. Nothing that reads a secret runs on a pull request.
- Third-party actions pinned to a full commit, not a tag.
- A queued, cancelled or unavailable check blocks the merge (rule 4.3).
- `9.1 PASS` counts only from accounts with write access to the repository, never from an outside commenter. Agents here act through Sam's account, so this gate proves that a review was recorded for the exact commit, not who did it; the pull request must link the reviewer's findings (D62, Proposed; Sam had no preference).
- Database migrations in `packages/worker/migrations/` are applied by the Worker's own `deploy` script, before it deploys. A later migration takes the next free number; two branches must not use the same one.
- The `workflows` and `workflow-syntax` checks enforce what a machine can of this list.

## Releasing the app

`release-app.yml` builds, signs and uploads the app to TestFlight. An agent wrote it with Sam's agreement (D310); Sam merges changes to it. It is started by hand, from `main` only: Actions, `release-app`, Run workflow. An agent may start it, once a change to `app/` is on `main` with its checks passed (D314), and tells Sam what is new in the build. Its first run, on 29 Dec 2026, signed and uploaded build 1 on the first try; Apple finished processing it two minutes later.

1. **find**: picks the newest commit of `main` that has passed `checks`, as a deploy does.
2. **archive**: `app/archive.sh` builds that commit for a real device with the real settings. It runs the project's own build, so it is never given the key. `app/check.sh` runs the same script with placeholders, so a pull request that would break a release fails first.
3. **upload**: `tools/deploy/upload-app.sh` has Apple sign the archive (D311) and uploads it, for internal testers only (D312). The build number is the run's number.

**By April 2027:** Apple will refuse uploads not built with the iOS 27 SDK (Xcode 27) or later. Build 1 used the iOS 26.5 SDK, from the `macos-26-intel` runner. Move `release-app.yml` and `app-checks.yml` to a runner that has Xcode 27 before then.

A new build is needed only when `app/**` changes, and at least every 90 days because TestFlight builds expire. Put the expiry date in `docs/secrets-and-keys.md` beside the signing entries so it is not a surprise.

## Settings only Sam can make

Listed here so the workflow pull request can name them. An agent does not change repository settings.

1. Protect `main`: require a pull request with no approvals needed, require the `checks` status, block force pushes. Leave "require branches to be up to date" off.
2. Allow merge commits, and turn squash and rebase merging off. Squashing breaks branches stacked on the one merged. GitHub's automatic merge is not used.
3. Create a token for the Worker limited to the contents of the data repository, `srapley-spec/recipes` (created 29 Dec 2026).
4. Create the `production` environment, restrict it to `main`, and put `CLOUDFLARE_API_TOKEN` in it. The token is scoped to editing this one Worker and its D1 database, because a deploy applies database migrations first. Then set two repository variables: `CLOUDFLARE_ACCOUNT_ID`, and `DEPLOY_ENABLED` to `true`. Set a third, `DATA_REPOSITORY`, to `srapley-spec/recipes`; until then the site is built from this repository's `recipes/`. The Worker has the same setting in `packages/worker/wrangler.jsonc`, so change both together. None is a secret. The list in `tools/config/compatibility.json` was emptied on 29 Dec 2026, so the deploy no longer stops for it.
5a. In his Apple developer account: the app's identifier with push notifications enabled, a push key for the Worker, the TestFlight app, and Laura as a tester.
6. Create the Cloudflare resources and Worker secrets in `docs/secrets-and-keys.md`. The database (D1) and the key-value store (KV) were created on 29 Dec 2026. Their ids, which are not secret, are in `packages/worker/wrangler.jsonc`, with the app's address as `PUBLIC_ORIGIN`. If the Worker is renamed or gets its own domain, change `PUBLIC_ORIGIN` in the same pull request.

## Data commits

Confirmed recipes, menus, finished cook records and photos are committed by the Worker to a separate data repository (D61, `interfaces.md` section 7). Nothing but the pipeline ever writes to this repository's `main`, so rule 3 has no exception here. Plans and live cooks are private and are not committed anywhere.

## Done means

- **Proven.** A pull request that breaks a check cannot merge: 23 was held on 29 Dec 2026 with "checks ended as failure on this commit".
- **Partly proven.** A draft was refused (7, 28 Dec 2026) and so was one that changes a workflow (25, 29 Dec 2026). A pull request from a fork is refused in the tests but has not been tried on GitHub.
- **Proven.** A merged change to the site or the Worker is deployed: 43, on 29 Dec 2026, was live about seven minutes after it merged. Nearly all of that is `checks` on `main`; the deploy takes under a minute.
- **Partly proven.** `data-changed` starts a deploy after the data repository changes: started by hand on 29 Dec 2026, it found a push from fifteen minutes before and the site was deployed within a minute. Its schedule is not proven: in its first three hours on `main` GitHub had not run it once. On the same day `merge-when-green`, asked for twice an hour, was run twice in the first thirteen hours, and the nightly checks came more than seven hours late. Nothing may depend on a schedule being on time.
- **Done.** `docs/secrets-and-keys.md` lists `CLOUDFLARE_API_TOKEN` with its real creation date.
- **Done.** `CLAUDE.md` no longer says that nothing has been deployed.
- **Done.** `tools/config/compatibility.json` lists nothing as not in use (29 Dec 2026). From here a schema or a contract test may only change in ways old data survives.
