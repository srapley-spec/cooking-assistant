# Feature register

What Sam or Laura asked for, and the tests that prove each still works (development rule 11.3). The gate fails if a listed test disappears. Removing a feature needs `Removes feature: <id> — Sam approved <date>`.

Each pull request that builds one fills in its row. Ids match `test-plan.md` section 2.

| Id | Feature | Asked for | Proving tests |
|---|---|---|---|
| F1 | One recipe format for every source | Sam, 28 Dec 2026 | `packages/core/src/validate/recipe.test.ts` |
| F2 | Menu, course, dish, part, with reuse | Sam, 28 Dec 2026 | `packages/core/src/timeline/order.test.ts#a part used by two dishes appears in both`, `packages/core/src/validate/documents.test.ts#a menu lists dishes that exist`, `tests/browser/recipes.spec.ts#a menu holds its courses, and they hold their dishes` |
| F3 | One merged timeline worked back from the eat-at time, with per-meal adaptations | Sam, 28 Dec 2026 | `packages/core/src/timeline/build.test.ts`, `packages/core/src/timeline/order.test.ts`, `tests/browser/meal.spec.ts#the plan shows every step, what to check`, `packages/site/src/plan/plan-view.test.ts` |
| F4 | Clashes between dishes are flagged | Sam, 28 Dec 2026 | `packages/core/src/timeline/clashes.test.ts`, `packages/core/src/timeline/equipment.test.ts`, `packages/site/src/plan/plan-view.test.ts#what does not work is kept apart` |
| F5 | "Running late" moves everything after | Sam, 28 Dec 2026 | `packages/core/src/timeline/shift.test.ts`, `packages/worker/api/cooks.test.ts#running late moves what has not started, and the time to eat`, `tests/browser/meal.spec.ts#running late moves when the meal is eaten`, `tests/browser/cook.spec.ts#running late, more time, a new timer and the speaker all reach the Worker` |
| F6 | Every step can be opened, closed, marked done, with status always clear | Sam, 28 Dec 2026 | `packages/worker/api/cooks.test.ts#a step can be marked twice, keeps the first time, and can be undone`, `tests/browser/meal.spec.ts#the plan shows every step, what to check`, `tests/browser/cook.spec.ts#a step opens its method and can be marked done, and undone`, `tests/browser/meal.spec.ts#an early step can be marked done and taken back, and a timed one is left to the cook` |
| F7 | Built-in timers that say what they mean | Sam, 28 Dec 2026 | `packages/worker/live/alerts.test.ts#a device is given the alerts to come, in order, with stable short ids`, `packages/worker/live/alerts.test.ts#a timer that nothing hands over to is announced once, when it starts`, `tests/browser/cook.spec.ts#everything going on is on one screen`, `packages/site/src/cook/cook-view.test.ts` |
| F8 | Probe temperatures plotted with a forecast | Sam, 28 Dec 2026 | `packages/core/src/probes/probes.test.ts`, `tests/browser/cook.spec.ts#everything going on is on one screen`, `packages/site/src/plot/plot-view.test.ts` |
| F9 | Ovens compared with what the step needs; never controlled | Sam, 28 Dec 2026 | `packages/worker/live/readings.test.ts`, `tests/browser/cook.spec.ts#everything going on is on one screen` |
| F10 | Alerts on the phone and spoken, kitchen speaker as fallback, unconfirmed steps chased | Sam, 28 Dec 2026 | `packages/worker/live/alerts.test.ts`, `packages/worker/adapters/push/push.test.ts`, `packages/site/src/cook/alert-speaker.test.ts` |
| F11 | Away mode | Sam, 28 Dec 2026 | `packages/worker/live/alerts.test.ts#an away cook never touches the house`, `packages/worker/live/alerts.test.ts#a home cook that loses the house goes quiet, says so, and recovers`, `tests/browser/cook.spec.ts#away from home, temperatures are typed in and nothing in the house is shown` |
| F13 | Shopping list to Reminders | Sam, 28 Dec 2026 | `packages/core/src/shopping/shopping-list.test.ts`, `packages/worker/api/plans.test.ts#what someone already has stays said when the plan is rebuilt`, `tests/browser/meal.spec.ts#what is in the house is unticked, and the rest can be copied`, `packages/site/src/shop/shop-view.test.ts` |
| F14 | Add a recipe from a page, photo or voice note, confirmed before saving | Sam, 28 Dec 2026 | `packages/worker/assistant/capture.test.ts`, `packages/worker/adapters/web-page.test.ts`, `packages/worker/photos/jpeg.test.ts`, `tests/browser/add-recipe.spec.ts#a pasted link becomes a draft to check, and nothing is saved`, `tests/browser/add-recipe.spec.ts#a draft shows what to check, and is saved as corrected` |
| F15 | Adjust a meal with the assistant; changes shown as before and after | Sam, 28 Dec 2026 | `packages/worker/proposals/proposals.test.ts`, `packages/worker/proposals/describe.test.ts`, `packages/worker/assistant/jobs.test.ts`, `tests/browser/adjust.spec.ts#asking for a change brings back a proposal, and accepting it saves it` |
| F16 | How people like things cooked is captured and used | Sam, 28 Dec 2026 | `packages/core/src/people/people.test.ts`, `packages/core/src/people/needs.test.ts`, `packages/worker/api/household.test.ts`, `packages/worker/assistant/jobs.test.ts#a preference is worked out without the model hearing a name`, `tests/browser/meal.spec.ts#naming who is coming counts how everyone likes things`, `tests/browser/household.spec.ts#a person can be added, with a need and how they like things` |
| F17 | A heart each and feedback that feeds next time | Sam, 28 Dec 2026 | `packages/worker/api/memories.test.ts`, `packages/worker/proposals/proposals.test.ts#feedback said aloud waits, then is kept as said`, `tests/browser/debrief.spec.ts#a heart, a line and a photo are saved for the dish they are about`, `tests/browser/debrief.spec.ts#talking it over brings back what it heard and what it would change` |
| F12 | A cook carries on with no signal, and marks made meanwhile are sent later | Proposed (spec section 11) | `tests/browser/cook.spec.ts#with no signal timers carry on, and marks are sent when it is back`, `tests/browser/offline.spec.ts#a cook opened before opens again with no signal`, `packages/site/src/live/local-cook.test.ts`, `packages/core/src/live/carry-on.test.ts` |
| F19 | Home with one thing in progress and "Up next" | Sam, 28 Dec 2026 | `tests/browser/home.spec.ts#it shows the meal planned, what is waiting, favourites and ideas for now`, `tests/browser/home.spec.ts#the one thing in progress is a cook, when there is one`, `packages/site/src/home/home-view.test.ts`, `packages/core/src/library/library.test.ts` |
| F20 | The same functionality on iPhone and iPad | Sam, 28 Dec 2026 | `tests/browser/recipes.spec.ts#a recipe opens beside the list where there is room, and on its own page where not`, `tests/browser/meal.spec.ts#the plan shows every step, what to check` |
| F21 | HomeView shows the current and next step | Sam, 28 Dec 2026 | `tests/browser/now.spec.ts#the current and next step are shown`, `tests/browser/now.spec.ts#Done moves on to the next step` |
| — | Adjust and shop can be skipped; any step reachable at any time | Sam, 28 Dec 2026 | `tests/browser/meal.spec.ts#a menu can be read without signing in`, `tests/browser/meal.spec.ts#shopping can be skipped, and any step opened from any other` |
| — | Voice with his own Claude or ChatGPT, which can see and act on the live cook | Sam, 28 Dec 2026 | `packages/worker/mcp/voice.test.ts` |

## Agreements that must not be reversed (rule 11.1)

- The app never controls an appliance.
- Nothing from an AI is saved without a person confirming it.
- The kitchen list, preferences, needs and a child's name never reach the public repo.
- Master recipes are not changed by a single meal's adaptations.
- A recorded gap is shown as a gap, never filled with a guess.
