# Test plan

What must be tested, how, and what gates a merge. **Proposed** (Claude, 28 Dec 2026; not reviewed by Sam). The development rules it implements are in `docs/development-rules.md` (rules 4, 5, 6, 9 and 11).

Ground rules:

- Tests exercise production code, never a parallel mock of it (5.3).
- Fixtures are invented recipes, menus and people. Tests never read `recipes/`, `menus/`, `cooks/` or `photos/`, and never contain a real person's name.
- Automated tests never touch the real house, a real Reminders list, a real phone or the real model API (5.6). Those are device tests, section 6.
- A test that nothing runs is a gap (4.12). Every suite below runs on every pull request that touches its paths, and all of them run nightly on `main`.
- Never skip, weaken or delete a failing test to get green (4.4).

## 1. Levels

| Level | What | Tool (Proposed) | Runs |
|---|---|---|---|
| Unit | `packages/core/` functions, one behaviour each | Vitest | Every pull request |
| Contract | Each interface in `docs/interfaces.md`, against fixtures in `tests/contracts/`, on both sides of the boundary | Vitest with JSON Schema validation | Every pull request |
| Integration | The Worker end to end in a local runtime with fake GitHub, fake model, fake push and a fake Home Assistant | Miniflare or `wrangler dev` under Vitest | Every pull request touching `packages/worker/` or `packages/core/` |
| Browser | Screens drawn from contract fixtures at three sizes: phone 390 wide, iPad 1194 by 834, HomeView 1024 by 640 (assumed) | Playwright, WebKit and Chromium | Every pull request touching `packages/` |
| Simulated cook | Five kinds of meal the app should handle, from start to finish through the real Worker with a pretend cook, clock and house, against `tests/simulate/expectations.json` (`docs/stories/simulated-cooks.md`) | Vitest in the Worker's runtime | Every pull request touching `packages/worker/` or `packages/core/` |
| Simulated cook, shown | A few moments of each simulated cook of one dish, shown to the real Cook screen at the phone's size, against `tests/simulate/shown-expectations.json` | Playwright, with the moments kept by a Vitest snapshot | Every pull request that runs the browser tests |
| Device | Things only real hardware can show | A person, from `docs/physical-tests.md` | When the change is live |

## 2. Functional tests, by feature

Each row becomes a file in `tests/features/` with its proving tests (rule 11.3). "Edge" lists the cases rule 5.4 asks for.

| Id | Feature | Must prove | Edge cases |
|---|---|---|---|
| F1 | Recipe format | A valid recipe passes; each kind of invalid recipe fails with a useful message | Missing source; unknown field; a recipe that contains itself directly and through another; a `parts` id that does not exist; a step naming an option that does not exist |
| F2 | Hierarchy | A menu shows its courses and dishes nested; a dish shows its parts; "used in" is correct and computed | A part used by two dishes; an empty course; a dish in no menu |
| F3 | Timeline | Steps are worked back from the eat-at time; adaptations override the master without changing it; changed steps are marked | Dishes toggled off; a step that can wait; an eat-at time that makes the first step earlier than now |
| F4 | Clashes | Two steps needing one oven at once are flagged; different settings on one oven are flagged | Away mode's generic kitchen; equipment missing from the kitchen list |
| F5 | Running late | A shift moves every later step and nothing already done | Shift twice; negative shift; shift after the last step |
| F6 | Step status | Each of the six statuses is reached and shown with text, not colour alone | Mark done then undo; skip then unskip; a step passed and never confirmed stays "not confirmed" and is chased |
| F7 | Timers | Fixed, probe-target and hold timers each end with the right instruction and clock time | Two timers within the merge window become one alert; a probe timer with no positive rate shows "check by hand" |
| F8 | Forecast | Reproduces the Christmas 2026 curves within a stated tolerance: the rare joint's time to target, and the rise while resting is plotted, not forecast | One reading; a missing reading; a falling temperature; a stale probe |
| F9 | Oven check | Reported setting and temperature are compared with what the current step needs | Oven off; oven not reporting; away mode has no check |
| F10 | Alerts | Local notifications scheduled for known timers and replaced when the state changes, never more than 60 pending (iOS keeps at most 64); a pushed alert for anything unpredictable; one alert is never shown twice; the device makes a sound, or with the voice on speaks and reports it; with no report in 10 seconds the speaker route is used once; repeats at 2 and 5 minutes then stops | Speaker switch off; away mode never nudges the house; two devices both speak; an alert confirmed before the delay |
| F11 | Away mode | Generic kitchen, typed readings, no oven checks, no nudge to the house, record marked away | A home cook with no readings for 2 minutes becomes degraded and says so; readings resume |
| F12 | Offline | A loaded cook keeps its timers and steps with no signal and syncs when it returns | Marks made offline on two devices |
| F13 | Shopping | One merged list from the plan; what is in the house is left out; the items handed to the bridge are one per line | Same item in two dishes with the same unit; with different units; a plan with adaptations; something that may be in the cupboard is not sent until somebody has looked |
| F14 | Capture and confirm | A draft is not saved until confirmed; confirming validates and commits; uncertain values are flagged | Model returns invalid output; user edits then confirms; reject |
| F15 | Proposals | Shown as before and after with a reason; accept changes the target; reject changes nothing | A proposal whose target has changed since; a proposal that would break a need |
| F16 | Preferences and needs | Counts per option are computed from who is coming; quantities and timers split; a need is flagged on every plan and cannot be overridden by a proposal | A person with no preference; a person in two groups that disagree |
| F17 | Debrief | Feedback is saved against the right level (menu, course, recipe, step); hearts are per person | Feedback on a part shows on every dish that uses it |
| F18 | Cook record | Real step times, probe curves and gaps are written and committed; it pins recipe commits | Finish with unconfirmed steps; a cook abandoned part way |
| F19 | Home | Carry-on shows the one thing in progress or nothing; Up next orders planned meals first, then seasonal ideas, favourites first | Nothing planned; nothing in season; two things in progress |
| F20 | Same on every device | Every function reachable on a phone is reachable on an iPad, and the reverse | Checked by a route list compared across layouts |
| F27 | Asking for a new recipe | A sentence becomes a draft marked untested; the mark survives confirming and goes when a cook that used it ends or somebody says it was cooked. What you have becomes ideas, an answer back changes them, and one becomes a draft | A target below the table; a limit of the model's own; a need broken by an existing part; a name from People in the recipe; a screen or an assistant that leaves out the mark; an idea somebody cannot eat, that gives a temperature or that names a recipe there is not; a message past the last; a failure, which keeps the words |
| F32 | Cooked or not cooked yet | Every recipe says one or the other in the list and on its card, to somebody signed in; the switch shows one kind, with counts; one tap marks a recipe and its parts, and undo puts back exactly what was marked; ending a cook marks what had a step ticked, commits nothing, and the debrief asks about the rest; no commit has the mark or a person's name in it; a recipe saved before the marks has been cooked only if a meal written up afterwards has it; a new recipe starts as not cooked yet unless its draft says otherwise | A part that was cooked before the dish; undo naming a recipe that is not a part; a cook that has not ended; prep on its own; signed out, or no answer from the server, when nothing may be said either way |
| F65 | One dish at the cook's own pace | Nothing is due, late or announced until started; a started timer runs for the recipe's length and is announced once; the list never changes order; a mark moves nothing else; several dishes keep the timetable | A timer started before the step it follows; a start taken back, and made again; a step done by hand asked to start; a cook by the clock asked to start; a mark made with no signal; a kitchen that reports nothing and a recipe with no probe |
| F77 | A step's own share, and asking about a step | A step that takes part of an ingredient shows its own share, scaled; shares of more than there is are refused; the share is not listed again under what to get out; a question about a step opens on the step | A step with no share of its own; a share of something with no quantity; a share of something the step does not use; a finished step, which offers no question |
| F79 | The freezer and needs in what the assistant is told | Every job that is told the cupboard is told the freezer, without where it is kept; the two jobs that change a recipe are told what must be avoided | An empty freezer; a meal cooked somewhere else; a job's words that do not explain the list |
| F80 | The cupboard section | The public list with what was changed since is what the screen, the shopping list and the assistant all use; the public list is never written to; each step can be undone | No public list, or one that lost a thing somebody changed; two things just alike; an edit from before something ran out; a date that is no real day; somebody's name in a thing's name |
| F21 | HomeView page | Shows the current and next step and updates | The last step; nothing cooking |
| F22 | Recipe pages | Each recipe has an HTML page with valid schema.org Recipe markup and a text copy | A recipe with parts; a recipe with stages |
| F23 | Meals across days | Meals on different days share one list, and each line says which meals it is for; what was sent is not sent again; a meal moved to another day keeps what was bought | A meal that grows or shrinks after sending; one in the house for one meal and not another; a meal whose recipe no longer works; a meal removed after sending |
| F24 | The recipe box | A photo or a link becomes a draft and then a card drawn by the same component as every other; it saves with only a name, ingredients and a method; it is filed under both lists; it is found by name, ingredient, source and filing as soon as it is saved | A recipe with no timings; two photos of one recipe; a link shared from the browser; a new category added while filing; a search made seconds after saving |
| F28 | Allergen tags | Unchecked, has it and free are told apart everywhere a recipe is shown; only a person can say free; a part, a new ingredient or a contrary ingredient takes it away; a need is met only by free | "Flour or gluten-free flour"; "gluten-free sausages wrapped in puff pastry"; "non-gluten-free"; a new method step; a check on a version nobody saw; cornflour; oats; a part that is missing |
| F25 | Passkeys | A passkey signs a new device in as its person; the code still works | From another site; without a face, finger or passcode; used twice; too late; removed; a shared device; a browser that has none; an invite used twice, too late, guessed, or made by a device since signed out |

## 3. Interface tests

One contract suite per row of the map in `docs/interfaces.md`.

| Interface | Tested by |
|---|---|
| I1 core | Table-driven fixtures per function |
| I2 site to Worker | Every endpoint: success, each error code, missing and wrong bearer token; the live connection needs a valid one-use ticket and sends state on change and on reconnect. The site is tested against the same fixtures, so both sides agree |
| I3 MCP | Every tool with valid and invalid arguments; proof that no tool can confirm, delete, read a secret or reach the house; each tool returns the same result as its I2 endpoint |
| I4 ingest | Accepts a valid batch; rejects a wrong secret; rejects when no home cook is active; ignores unknown sources and fields; a gap of 2 minutes sets degraded |
| I5 speaker | The nudge request has an empty body and no query; `/speak/next` returns the same sentence until it is reported spoken or 60 seconds pass, then 204; every rule in `config/alerts.json` |
| I6 model | With a fake provider: valid output accepted; invalid output retried once then an error; the cap blocks the call before it is made; no secret appears in any prompt |
| I7 GitHub | With a fake GitHub: writes only under the allowed paths; refuses an invalid file; one commit per item |
| I8 push | With a fake Apple push service: payload shape; a device token Apple rejects is removed |
| I10 speech | Through a fake frame: the sentence handed over, and `/spoken` posted once when it finishes |
| I9 Reminders | The items handed to the bridge, line by line. The write itself is a device test |
| I13 bridge | Every method and event against a recorded contract, from both sides: the site against a fake frame, the frame's unit tests against the same fixtures. An old bridge version still works with the current site. A page from another origin gets no answer |
| I11 recipe pages | Markup validated against the schema.org Recipe shape |
| I12 data | Every schema has valid and invalid fixtures; a breaking change to a schema or contract fails the compatibility check against `main` (rule 11.6) |

## 4. Non-functional tests

Targets are **Proposed** starting points; change them with evidence.

| Id | Quality | Requirement | How it is tested |
|---|---|---|---|
| N1 | Security: access | No write, private read or model call succeeds without a valid device token; the household code is accepted only at sign-in and is rate limited; a live-connection ticket works once; a passkey's answer works once, only from this site, only with a face, a finger or a passcode, and only for the device it was asked on; an invite works once and for a limited time; the ingest secret works only on its six requests; MCP sign-in cannot reach household-code endpoints | Integration tests over every route, generated from the route list so a new route cannot be missed |
| N2 | Security: secrets | No secret in the repo, the built site, logs, error messages or prompts | Secret scan on every push (rule 12.2); a test that greps the built site and captured logs for each secret's fixture value |
| N3 | Privacy | The built site and every committed file contain no person's preferences or needs, no make or model of equipment, and no name outside an allow-list of the two adults | A check over the build and the data folders; a test that a cook record carries counts only |
| N4 | Household safety | The Worker has no code path that calls Home Assistant other than the empty nudge. An oven is ordered only by a signed-in device; an order is handed out once, and lapses; no other appliance can be controlled | A test that the only outbound house request has an empty body; `oven-orders.test.ts`; review that the voice assistant has no tool for it; review under rule 9.1 |
| N5 | Food safety | A hot-holding or minimum-temperature breach is always shown; an accepted proposal cannot set a target below a recipe's safe minimum | Unit tests on `holdSafety` and on proposal acceptance |
| N6 | AI containment | Nothing from the model or the MCP server changes stored data without a person's confirm | Integration tests: every assistant path ends in a draft or proposal |
| N7 | Timeliness | State change to every open screen in under 2 seconds on a home connection; alert notification sent within 2 seconds of the timer ending | Integration timing with a fake clock; real arrival time is a device test |
| N8 | Performance | First load under 2 seconds on a phone on home Wi-Fi; the cook screen stays responsive with 40 steps, 4 probes and 3 hours of readings | Lighthouse budget in CI; a browser test with a large fixture |
| N9 | Resilience | Worker restart mid-cook loses nothing; a duplicate or out-of-order reading does not corrupt a curve; the live connection reconnects | Integration tests that restart the cook object and replay readings out of order |
| N10 | Offline | See F12 | Browser test with the network off |
| N11 | Accessibility | Text contrast at least 4.5 to 1 in light and dark; targets at least 44px, and 64px on cook screens; every control has a name; status never by colour alone; works at 200% text size | axe in browser tests; a token contrast check; target-size assertions |
| N12 | Layout | No horizontal scroll and no clipped text at the three sizes, in light and dark. Nothing sits under the clock, the camera or the line at the foot of an iPhone or iPad, at the top or scrolled | Browser screenshots compared per screen; `tests/browser/covered-edges.spec.ts` covers the edges as a phone does |
| N13 | Cost | The model spending cap holds; usage is logged per job | Integration test that the call after the cap is refused |
| N14 | Load on the house | Ingest is rate limited and batches; nothing here queries Home Assistant | Contract test on I4; review |
| N15 | Code structure | No source file over 300 lines (Proposed number); no logic in `packages/site/src/screens/`; no recipe or equipment name in code; `packages/core/` imports nothing with side effects | Lint rules and a custom check in CI |
| N16 | Compatibility | A published contract version never breaks | Compatibility check against `main` on every pull request |
| N17 | Documentation | Code changes come with a docs change, a release note line and, for a build pull request, a `Board:` line | CI checks (rules 7.2, 16.3, 17.5) |

## 5. Gate: checks by path (rule 4.2)

| Paths changed | Required checks |
|---|---|
| `packages/core/**` | Unit, contract, integration, browser, structure |
| `packages/site/src/components/**`, `packages/site/src/screens/**`, `packages/site/src/styles/**` | Unit, contract, browser, accessibility, layout, structure |
| `packages/worker/**` | Unit, contract, integration, security, secret scan |
| `schemas/**`, `tests/contracts/**` | Contract (for `tests/contracts/**`, the frame's side too, on Linux), compatibility, integration; independent review |
| `recipes/**`, `menus/**`, `cooks/**`, `photos/**`, `config/**` | Schema validation, privacy check |
| `docs/**` only | Links, privacy check, secret scan |
| `app/**` | Swift build and unit tests on a Mac runner, bridge contract; independent review |
| `.github/workflows/**` | All checks; merged by Sam only |
| Anything but documents (`docs/review-paths.json`) | Independent review |
| Anything | Secret scan, privacy check, docs check, release-note check |

Everything runs nightly on `main`.

## 6. Device tests

These need Sam's devices and go on `docs/physical-tests.md` once there is something to open. They are the "Unverified" items in spec section 13, plus acceptance of each feature in the kitchen.

| Id | Test | Looks for |
|---|---|---|
| T1 | Open a recipe page and the current-step page on the HomeView | Cooking mode offered; the page keeps updating for 10 minutes; note the real screen size |
| T2 | Let timers end with the app on screen, in the background, and with the phone locked, on iPhone and iPad, during a cook of at least three hours | Whether it speaks in each case, early and late in the cook |
| T3 | Let a scheduled timer and a pushed alert each end with both phones and the iPad locked | Each arrives on every device, and how late |
| T4 | Send a 39-line list to Reminders from the app | 39 reminders in "Shopping", in order, with quantities |
| T5 | In Claude voice and ChatGPT voice, ask "how is the beef doing?" and "start a ten minute timer" | Whether each calls the server, how long it takes, whether the timer appears |
| T6 | With the probe integration installed, read all four probes from the kitchen | Readings arrive; range is enough |
| T7 | Trigger the speaker fallback | The kitchen speaker says the sentence once, over music, and music resumes |
| T8 | Confirm a recipe and time how long until it shows on the site | Minutes |

T9 and T10 are in spec section 13: opening Claude or ChatGPT from the app with a request written, and one announcement on the kitchen speaker over music.

Record each as PASS, FAIL or NOT RUN with the build and the scenario (rule 6.2).

## 6a. The required core

This plan is larger than a two-person app warrants, and it was written before any code. The gate for merging is this core; the rest is added as each feature is built and is reported as "not built" until then, never as a pass.

- Every function in `packages/core/` has unit tests, including the worked timeline.
- Every schema has valid and invalid fixtures.
- Every endpoint, MCP tool and bridge method has a contract test for success, each error and no sign-in (N1).
- Privacy check, secret scan and structure check (N15) on every pull request.
- One browser test per screen at the three sizes, with the accessibility scan.

**The privacy check** is mechanical and limited: it fails on any term in a private deny-list held as a repository secret-free pattern file of generic terms (equipment makes, the words for private fields such as `preferences` or `needs` in a public data file), on image files with location data, and on any data file outside the public folders. It cannot catch a name typed into free text. That is why nothing free-text is published without a person seeing a "this will be public" confirmation (interfaces section 2, finish).

## 7. Acceptance for version 1

Cook Christmas dinner 2026 again from the app, as a replay of the recorded day and then as a real meal: the plan matches the recorded timeline; the probe forecasts track the recorded curves; every alert fires with the right words; the cook record written at the end has no gaps that the app could have filled itself.
