# Story: the build, in order

Status: not started. Sam decided on 28 Dec 2026 to build the whole design in one go and then show it to Laura for feedback. There is no reduced first version.

One go does not mean one pull request. Each numbered item below is one or more small pull requests under the rules. The order puts the things that might not work on real devices first, so a failure changes the design before much depends on it.

## Stage A. The gate

1. `docs/stories/pipeline.md`: scaffold, checks, automatic merge, deploys. Sam merges the workflow files and makes the settings listed there.

## Stage B. Device risks first

Each of these is real code that is kept, built to the contracts in `docs/interfaces.md`, and as small as will let the named device test run. Sam runs each test as its item lands and records the result in `docs/physical-tests.md`. A FAIL is recorded in `docs/decisions.md` with what changes.

2. **Recipe validation and one recipe page.** `validateRecipe` in core; the generated HTML page with recipe markup and the text copy, for `recipes/trifle.json`. Enables T1 (cooking mode) and T8.
3. **Worker skeleton, sign-in and cook state.** Device sign-in, `GET /cooks/:id/state`, the live connection, and one invented example cook with a clock that can be started.
4. **Current and next step page**, driven by the live connection, with Done. Enables T1 (does the HomeView keep a page live, does it keep its sign-in, what size is the screen).
5. **The Swift frame and its bridge** (`interfaces.md` section 13): one web view on the site's origin, `info`, permissions, and the browser fallback in `packages/site/src/platform/`. Sam releases the first TestFlight build. Independent review.
6. **One timer, notified and spoken**: local schedule, one pushed alert, speech with the phone locked. Enables T2 and T3.
6a. **Reminders** with an invented 39-line list. Enables T4.
7. **Voice connector stub**: sign-in, `get_cook_state`, `start_timer`. Enables T5.
8. **Ingest and speaker endpoints** with a fake Home Assistant in tests. The real automation is raised as an issue on the Home Assistant side for Sam. Enables T6, T7 and T10.

## Stage C. The rest of the design

9. Schemas for menus, plans, the kitchen and cook records, with invented fixtures: a two-course menu, a plan with two serve times, the generic kitchen. One timeline for that plan worked by hand and committed as the expected result. Independent review.
10. Core: resolve parts, scale, build the timeline, find clashes, shift (`docs/timeline.md`). The first pull request adds a worked example computed by the code and checked by hand.
11. Home and Recipes, on phone and iPad.
12. Menu, plan and timeline screens. Private storage of plans.
13. The cook: all timers, the cook screen on phone, iPad kitchen display and HomeView, running late, offline behaviour.
14. The assistant in the app: add a recipe and confirm, then adjust a meal, then ask about a step.
15. Shopping list and the hand-over to Reminders from a real plan.
16. House integration: probes, oven checks, forecast, speaker fallback, away mode.
17. People and preferences. The kitchen list.
18. Debrief, proposals, refine, hearts, photos.
19. The voice connector's full tool list.
20. The Christmas 2026 recipes entered as data, with gaps marked. Then show Laura.

Native SwiftUI screens, if any are wanted, come after Laura's feedback.

## Acceptance criteria

Each item above is a heading, not a full story. Before starting an item, write its story file under `docs/stories/` with acceptance criteria taken from the matching rows of `docs/test-plan.md` and `docs/features.md`, its exclusions, and what needs Sam (rule 7.4). Keep each to one page.

## Screens not yet drawn

The prototype draws every phone screen, and on iPad the kitchen display, Home and Recipes. The other iPad screens (menu, adjust, plan, shopping, debrief, add a recipe, people, kitchen) are built from the phone design using the two-column pattern in `prototype/PadHome.dc.html`: list on the left, detail on the right. Show Sam a screenshot of each in its pull request.

## Needs Sam

- The settings and secrets in `pipeline.md`.
- The model's key before item 14 (provider and cap: D110). Until then the assistant returns a fixed example behind the same interface.
- The app's signing and TestFlight workflow, the Apple settings in `pipeline.md`, and a TestFlight build whenever the frame changes.
- Installing the app on each device and typing the household code into each, and into the HomeView.
- The Home Assistant side: a local integration for the probes and the automation that pushes readings.
- Running T1 to T10.
- From Laura: the starter, the other puddings and the open details of the trifle. Do not ask Sam.

## Done means

- Every item merged through the pipeline and deployed.
- The required core of `docs/test-plan.md` passes, and the rest is either passing or listed as not built with a reason.
- T1 to T10 each have a result.
- `docs/features.md`, `docs/secrets-and-keys.md` and `docs/release-notes.md` are current.
