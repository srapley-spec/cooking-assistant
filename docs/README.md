# Documents

Everything needed to build this app is in this repository. Start with `spec.md`.

| You want | Read |
|---|---|
| What to build: requirements, behaviour, architecture, data, build order, open items | `spec.md` |
| Why each decision was made, and what it replaced | `decisions.md`, and a file for each subject since in [`decisions/`](decisions/README.md) |
| What changed on the way to the spec, and what was learned about the platforms (background; do not build from it) | `design-history.md` |
| The pipeline, the toolchain, and the settings only Sam can make | `stories/pipeline.md` |
| The build, in order | `stories/slice-1.md` |
| The iPhone and iPad app | `stories/app-frame.md` and `../app/README.md` |
| How a person uses it, stage by stage | `user-journey.md` |
| Every interface, internal and external, with payloads | `interfaces.md` |
| How a plan becomes a timeline | `timeline.md` |
| How a probe's finish is forecast | `forecast.md` |
| What must be tested: functional, interface, non-functional, device; and what gates a merge | `test-plan.md` |
| The rules for working here | `development-rules.md` |
| Colours, type, spacing, components, wording | `design-system/` |
| What every screen looks like and says | `prototype/` |
| The first piece of work | `stories/slice-1.md` |
| The schemas and the timeline | `stories/formats-and-timeline.md` |
| The recipe box: photo or link to a card, filed and searchable. What is built and what is missing | `stories/recipe-box.md` |
| The menu, plan, shopping, people and kitchen screens | `stories/meal-screens.md` |
| Making a menu from courses and dishes | `stories/make-a-menu.md` |
| Meals across days, and one shopping list for them | `stories/meals-across-days.md` |
| The assistant and debrief screens | `stories/assistant-and-debrief-screens.md` |
| The whole app in one page, for a phone, with invented data | `stories/preview.md` |
| Allergen tags: free of it, has it, or not checked | `stories/allergens.md` |
| Changing a saved recipe with the assistant | `stories/change-recipe.md` |
| What is probably in the cupboard, in the shopping list | `stories/cupboard-in-shopping.md` |
| What is in the cupboard, kept up to date in the app | `stories/cupboard.md` |
| What is in the freezer, and using it up | `stories/freezer.md` |
| Signing in with Face ID or Touch ID | `stories/passkeys.md` |
| The live cook, on the server | `stories/live-cook-server.md` |
| The assistant in the app, and what comes after a meal, on the server | `stories/assistant-server.md` |
| Asking for a new recipe | `stories/new-recipes.md` |
| The look: Recipe tin, and what of it is built | `stories/recipe-tin-look.md` |
| From a recipe to cooking it | `stories/cook-this.md` |
| Cooked, or not cooked yet | `stories/cooked-or-not.md` |
| A picture on every recipe | `stories/dish-pictures.md` |
| Prep in every recipe, and getting it done early | `stories/prep.md` |
| The live cook, on the screens | `stories/live-cook-screens.md` |
| Ending a cook: save it or delete it | `stories/ending-a-cook.md` |
| What a voice assistant can do | `stories/voice-tools.md` |
| The real model asked to write each kind of meal, its cap on spending, and what Sam has to set up | `stories/real-assistant-checks.md` |
| Every kind of meal cooked by a pretend cook, and the tests it is held against | `stories/simulated-cooks.md` and [`../tests/simulate/`](../tests/simulate/README.md) |
| The first real content and the worked example for every feature | `christmas-dinner-2026.md` |
| Invented examples of private data, for tests | `../tests/private-examples/README.md` |
| Features Sam or Laura asked for and the tests that prove them | [`../tests/features/`](../tests/features/README.md), a file each. What must not be reversed: `features.md` |
| Every secret, by name | `secrets-and-keys.md` |
| What is exempt from independent review | `review-paths.json` |
| The checks, and how to run them | [`../tools/README.md`](../tools/README.md) |
| Tests only a person can run | `physical-tests.md` |
| What each release changed | `release-notes.md`, and `release-notes/` for what has come since |

Also: `../schemas/` (data schemas), `../recipes/` (recipes in the format).

## Where rule 7.1's documents live

Architecture and interfaces: `spec.md` sections 5 to 8 and `interfaces.md`. Design and user journey: `design-system/`, `prototype/`, `user-journey.md`. Stories: `stories/`. Decisions: `decisions.md`. Test plan: `test-plan.md`. Release records: `release-notes.md`.

## What is not here, on purpose

Makes and models of the kitchen equipment, people's preferences and needs, and the Kitchen and People prototype screens. They are private. What equipment there is, and how it cooks, is here: `../packages/worker/config/home-kitchen.json` (D506). The spec describes their shape; the content lives behind the Worker. The canonical copy of the development rules is also private; `development-rules.md` restates everything that applies here.

## Known gaps in these documents

- An independent review on 28 Dec 2026 found four blockers. All four have been addressed in the documents (privacy, pipeline and toolchain, sign-in, recipe format and timeline), but the fixes have not themselves been reviewed, and the sign-in design needs independent review before it is built. The test plan is larger than a two-person app warrants; treat its required core as the gate.
- Interfaces and the test plan were written by Claude from the design and have not been reviewed by Sam or by an independent reviewer.
- No screen has been signed off as a baseline (development rule 17). The prototype has been reviewed and commented on.
- Seven iPad layouts and the portrait iPad are not drawn.
- The component list in `design-system/` was derived from the prototype; there are no built components.
- The Kitchen and People screens can only be seen in the live prototype, which is private to Sam.
