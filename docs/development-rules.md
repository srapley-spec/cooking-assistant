# Development rules

These are the rules every agent and person follows in this repository. They are Sam's standing rules for all his projects, written out here so that this repository can be built without access to anything else.

**Where they come from.** The canonical rules are kept by Sam privately. They describe other projects too, so they are not copied here word for word: this repository is public. This file restates every rule that applies to this project, keeps the original rule numbers so a reference such as "9.1" or "12.6" still works, and leaves out only history and detail about other systems. If you have access to the canonical file and it disagrees with this one, the canonical file wins; say so in an issue and bring this file into line.

Rules are agent-neutral. They apply to Claude, Codex and any person.

## 1. Main is the only source of releases

1.1 Work on a short-lived branch made from the latest `main`. Never commit directly to `main`. Data the Worker commits after a person confirms it (recipes, menus, finished cook records, photos of food) goes to a separate data repository, so there is no exception here.

1.2 Every code and documentation change reaches `main` through a pull request. Releases come only from a tested `main` revision, through the pipeline. Never deploy a branch, a local checkout or a development build as the release.

1.3 **What merging to `main` deploys here:** the Cloudflare Worker, which also serves the site. Before marking a pull request ready, check what your change will deploy, not only what you meant to change.

## 2. Branches are small and short-lived

2.1 One branch holds one coherent, reviewable change. It is merged or deleted in the same session.

2.2 No long-running branches.

2.3 Short cycle time means small changes merged promptly, never weaker testing.

2.4 **Blocked work is kept, not discarded.** If the gate fails and you can't fix it in the session: convert the pull request to a draft, push the branch, and open an issue labelled `blocked` with the cause and the acceptance criteria for finishing it. Never close a pull request in a way that loses work. A blocked draft older than 24 hours is Sam's decision.

## 3. Only the pipeline merges

3.1 The agent owns delivery through to merge. It creates the pull request, marks it ready once its own checks pass, resolves review feedback, failed checks and conflicts, enables the repository's automatic merge ("Merge when green"), and verifies that the pull request actually merged. Sam does not approve or merge routine pull requests. No agent bypasses the gate or pushes to `main`. If automatic merge is missing or fails, investigate, fix what you are allowed to fix, and report the specific blocker. Do not merge by hand and do not leave a green pull request waiting for Sam.

3.2 The pipeline merges branches whose names start with a known agent prefix: `claude/` or `codex/`. It never merges drafts, forks, or changes to its own rules: `.github/`, `tools/merge/`, `tools/deploy/` and the files they load.

3.3 **Workflow changes are merged by Sam.** Workflows hold deploy secrets, so a session must never be able to weaken the gate and merge in the same step.

3.4 After the pipeline merges, the pipeline itself starts every check and release that `main` needs.

3.5 An agent never adds or edits a workflow that reads a signing or store secret, not even on a branch. A change that needs one is described in an issue for Sam. **In this repository** (Sam, 28 Dec 2026, asked whether an agent may write the deploy workflow: "Yes. It must."): an agent writes the workflow that deploys with the Cloudflare token. The token lives in an environment only `main` can use, and Sam merges the workflow (rule 3.3). Sam extended this on 29 Dec 2026, asked whether an agent may write the workflow that signs and uploads the iPhone app, for Sam to merge: "Yes" (D310). It covers that one workflow, uploading to TestFlight. The Apple key lives in the `app-release` environment, which only `main` can use, and Sam creates and pastes it. An agent may also start that workflow (Sam, 29 Dec 2026: "Yes, every build from now on", D314).

3.6 The pipeline tests the combination with `main`. Don't keep rebasing to chase a moving `main`. Until this repository's pipeline does batched combination testing, it says so in `CLAUDE.md` and each pull request is brought up to date once before it is marked ready.

3.7 A pull request handed to Sam (a workflow change) is kept ready to merge by its author until he merges it: no conflicts, up to date with `main`, every check green on its latest commit.

## 4. Main is protected by testing

4.1 The convention in rules 1 to 3 and the "Merge when green" gate are the protection. Never push to `main`, never merge by hand, never weaken a check.

4.2 **Required checks are chosen by path.** `docs/test-plan.md` lists which checks a change to which paths needs. Every check also runs nightly on `main`, so a path missing from the list is caught within a day.

4.3 The merge waits for every required check that ran. A queued, cancelled, billing-blocked or unavailable check is a blocker, never a pass. Never merge on top of a red `main`: fixing it comes first. The fix itself says `Mends main: <what>` in its description, and the pipeline merges it once it is tested in full on top of that `main` (`docs/stories/pipeline.md`).

4.4 Never skip a failing test, weaken an assertion or lower a gate to get green. If a test is wrong or obsolete, say why in the pull request.

4.5 A failure is investigated to its cause, never waved off as a flake. If GitHub and the local check disagree, tell Sam: the local check has a gap.

4.6 At the start of every session, check the latest `main` run before anything else.

4.7 **Fast path, narrow.** Copy, layout and docs changes may merge once the Linux checks pass on the final revision, with any remaining checks run on `main` straight after. Stored data, live feeds, keys, permissions and pipelines never qualify. If `main` then goes red the change is reverted automatically and Sam is told. Until this repository's pipeline implements the fast path, nothing merges before all its required checks pass.

4.8 **The pipeline is a gate, not a workbench.** Iterate locally or in a draft pull request. Mark a pull request ready only when the local checks pass and you expect the pipeline to pass. Never push just to find out whether something compiles or passes. If you can't run a check locally, say so in the pull request.

4.9 **Each change is tested once.** When the commit that lands on `main` has exactly the tree that passed on the pull request, `main` reuses that evidence.

4.11 **Keep checking `main`.** At the start of a session, before each new piece of work, after each of your own merges, and at least hourly in a long session. Red in your area: stop new work and fix it first. Red in someone else's area: tell its owner, then carry on.

4.12 **A test that nothing runs is a gap, not a pass.** Every test suite runs somewhere at least nightly. A suite with no runner is reported to Sam as a gap.

## 5. The regression pack grows with every change

5.1 New behaviour adds tests. A bug fix adds a regression test that fails before the fix and passes after it.

5.2 Keep the protections for scenarios that already worked while adding the new one.

5.3 Tests exercise production code, or production orchestration with injected dependencies. Not a separate mock implementation.

5.4 Cover success, failure, cancellation, stale data, denied permissions and partial completion where they apply.

5.5 Run the complete required gates, not only the new tests. If a local run can't complete, record it as not run, never as a pass.

5.6 Automated tests never touch the real house: they never call Home Assistant, play sound on a real speaker, or write to a real Reminders list. Live tests are agreed with Sam first and controlled. Here, fixtures are invented recipes and tests never read `recipes/`, `menus/`, `cooks/` or `photos/`.

## 6. Evidence is reported by kind

6.1 Report separately: build; unit and integration tests; browser tests and screenshots; read-only live probes; behaviour observed on a real device; Sam's reported experience.

6.2 Physical acceptance is recorded as **PASS, FAIL or NOT RUN**, with the build and the scenario.

6.3 Later failures narrow earlier successes. Never widen a claim beyond what was observed. "HTTP 200" is not "it spoke". "Notification sent" is not "notification arrived".

6.4 State confidence, and separate what was observed from what is inferred.

6.5 **The agent that built a change validates it in real use.** After it deploys, that agent watches the live behaviour it changed for long enough to see it work, and posts PASS or FAIL. What needs a person goes on Sam's physical test list (14.5).

## 7. Documentation is part of done

7.1 A behaviour change updates, in the same pull request: architecture and interfaces, design and user journey, the story (acceptance criteria, status, exclusions), decisions (choice, reason, trade-offs, what it supersedes), the test plan, and release notes. `docs/README.md` says where each lives.

7.2 CI enforces it: code changing with nothing under `docs/` fails, unless a commit says `Docs: none — <reason>`.

7.3 One authoritative current status per area. Older statements stay, clearly dated as history. Here: `docs/spec.md` is current; `docs/design-history.md` is background.

7.4 Remaining work is a story or an issue with acceptance criteria, never only in a chat.

7.5 Interface changes need Sam's express direction and update the design-system and user-journey documents.

## 8. Weekly review of open issues

8.1 At least once a week Sam is reminded of every open `blocked` issue and every open issue awaiting his decision, oldest first.

## 9. Independent review is by risk

9.1 **In this repository every change to code is reviewed before it merges** (Sam, 28 Dec 2026: "Get an independent agent to review all the code."). `docs/review-paths.json` exempts only documents. The reviewer looks hardest at security and authentication, stored data shapes, proxies and keys, and release pipelines: everything under `packages/worker/` that handles authentication, the household code, the model API key, the GitHub token, the Home Assistant ingest secret or the private store; every file under `schemas/`; every workflow; and `tools/`, which holds the gate itself.

9.2 Optional for a change to documents alone.

9.3 The reviewer is a separate agent that did not write the code. It makes deliberate one-line breakages (mutation testing) and probes edge cases against the story. The author fixes what it finds and re-runs the survivors.

9.5 **Review is enforced, not trusted.** The pipeline refuses to merge a pull request that touches a listed path until an independent reviewer has posted `9.1 PASS <commit>` for that pull request's exact head commit. A new commit needs a new PASS. `9.1 CHANGES NEEDED` holds it. Reviews are never skipped to save usage; if a review can't be done, the pull request waits.

## 10. Working alongside other agents

10.1 Inspect the working tree before editing. Never reset, overwrite, discard or rewrite another agent's work. Use your own checkout.

10.2 When the pipeline reports a conflict, bring in the latest `main`, resolve it so both changes keep their intended behaviour, run the checks locally and push. A pass on an earlier commit doesn't prove the resolution.

10.3 **A client draws what it is given.** No product logic in a client that the core or the Worker already decides. A client needing a new fact asks for a contract change first, with tests and fixtures. Contracts carry a version `v`; a client ignores what it doesn't understand.

10.4 Native code lives under `app/` and never keeps a second definition of anything the core decides. Here it is a thin frame with no screens (`interfaces.md` section 13).

The canonical rules also define a Programme role, a Product role, status issues, hourly reporting and lanes for many agents working at once (10.5 to 10.22). With one builder those don't apply. If Sam starts several agents on this repository, he will supply those rules; until then, a single builder reports to Sam directly and keeps one status issue up to date when something merges, fails, is blocked or is validated, in this form: Done / Evidence / Next / Needs Sam.

## 11. Regression contracts

11.1 The product and safety agreements that future work must not reverse are recorded in `docs/features.md`, and proved by tests.

11.2 No agent reverses one without Sam's say-so. Deferred or dropped scope is a decision, not unfinished work to pick up.

11.3 **Agreed features are registered and the gate protects them.** The files in `tests/features/` list what Sam or Laura asked for, with the date and the tests that prove it works. The gate fails if a listed test disappears. A pull request that removes a feature or one of its tests carries `Removes feature: <id> — Sam approved <date>`, written only with Sam's say-so.

11.4 A pull request that builds an agreed feature adds its register entry and proving test. A feature without a proving test is listed as such and backfilled.

11.6 **Versioned contracts protect every call across a module boundary.** Every such call is covered by a contract in `docs/interfaces.md` and a fixture in `tests/contracts/`. Within a version, changes are additive only. Removing or renaming anything, changing a type or meaning, making something required, or narrowing what is accepted needs a new version published alongside the old. The gate compares contracts with `main`, so editing a fixture in the same pull request as a breaking change does not pass. An old version is deprecated with a date and removed only when no client uses it, at least 14 days later, with `Removes contract: <id> vN — Sam approved <date>`.

## 12. Credentials, permissions and the household

12.1 Never ask for, type, paste or commit passwords, PINs, keys, tokens or account numbers: not in chat, the repo, fixtures, logs, screenshots or docs. Keys live in GitHub Actions secrets or the Cloudflare Worker's secrets. Sam enters credentials himself.

12.2 Run a secrets check before pushing.

12.4 Stop for what only Sam can do: sign-ins, device trust, physical actions, genuine decisions. Do everything else yourself.

12.5 **Household hard rules.** Home Assistant is read-only by default. No restarts, no configuration or network changes, and nothing that operates a device, without Sam's go-ahead. This app controls no appliance but the two ovens, and those only when a person presses the button for it (Sam, 1 Jan 2027, D720). Automations in Home Assistant belong to the Home Assistant repositories and are changed there, under their rules, not from here.

12.6 **Every secret and key is documented, and every change to one is recorded.** `docs/secrets-and-keys.md` lists each one: name, what it is, what uses it, when it last changed, when it expires, how to rotate it, and what fails when it is wrong. Names only, never values. Any pull request that adds, renames, stops using or changes how a secret is used updates the register in the same pull request.

12.7 **Reading Home Assistant must not overload it.** Never query state history with full attributes over more than one entity or more than one day; never run several large queries in parallel or back to back. Use hourly statistics, one entity at a time, with a pause between queries. If Home Assistant slows or returns an error, stop querying at once and tell Sam.

## 13. iPhone releases

Applies only when the native shell is built. Code under `ios/`; test builds are batched and sent only when Sam says. Sam will supply the full rule then.

## 14. Working with Sam

14.1 Direct and evidence-based. Investigate causes from code and data before proposing fixes. Run the tests before saying something works.

14.2 When unsure, ask, then record the answer in the repository. Don't silently overrule him.

14.3 Finish authorised work through release. A pull request is a merge mechanism, not another approval step. Respect an explicit instruction to wait.

14.4 Tell Sam about every failure found, with its cause and fix, even when the fix is already in.

14.5 **Sam's physical tests are listed and he is reminded.** A test only a person can do goes on one numbered list in `docs/physical-tests.md`. Each test is short, says what to do and what to look for, and appears only once the change is live. The result is recorded PASS, FAIL or NOT RUN.

## 15. Pipeline costs

15.3 This is a public repository: checks run on GitHub's standard hosted runners, which are free for public repositories. Never register or use a self-hosted runner here.

15.4 Nothing that describes the household, its network or its security goes in this repository.

15.6 Don't re-run or dispatch workflows by hand without a stated reason in the pull request or issue.

15.7 Never start a paid hosted macOS run. Only Sam switches those on. In this repository the standard Mac runner is free because the repository is public, and `app-checks.yml` uses it; a larger or paid Mac runner is still Sam's to switch on.

## 16. Every release has release notes

16.1 A release is anything that reaches Sam or Laura: a Worker deploy (which includes the site), a TestFlight build.

16.2 Brief, and about what changed. One line per fix or change, in the words of the person using the app, under **Fixes** and **Changes**, each linking its pull request. A release with nothing anyone would notice says so in one line.

16.3 Written with the change. Every pull request that releases something adds its note, as a file of its own in `docs/release-notes/`, in the same pull request. A pull request that releases nothing says `Release note: none — <reason>` in its description.

16.5 A release without notes is unfinished. Notes here are public: nothing about the household's routines, network or people.

## 17. Delivering a baselined design

17.1 A baseline is a set of screens Sam has signed off, with the design system and decisions they rest on, at a named commit, recorded in `docs/decisions.md` with his words. **No baseline exists yet**: Sam has reviewed the prototype and commented on it, but has not signed the screens off as a baseline.

17.5 Every build pull request says what it builds: `Board: <prototype file>` in its description, and its release note. Its tests draw the real screen against the contract's fixtures, not a stand-in.

17.6 A baselined screen changes only by a recorded decision, written into `docs/decisions/` before it is drawn or built. A builder who thinks a screen is wrong asks; it doesn't build something else.

17.8 A question about what a screen means goes to Sam (there is no Product role here). Make the smallest call that can be undone, mark it "pending Sam" in the pull request, and move on. A question that is irreversible, or touches safety, money or privacy, waits for him.
