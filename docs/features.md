# Feature register

What Sam or Laura asked for, and the tests that prove each still works (development rule 11.3). The gate fails if a listed test disappears. Removing a feature needs `Removes feature: <id> — Sam approved <date>`.

Each feature has a file in `../tests/features/`, whose README says how to write one. They are not here, because pull requests kept clashing in one table. Ids match `test-plan.md` section 2.

## Agreements that must not be reversed (rule 11.1)

- The app sets an oven only when a person presses the button that says what will be sent, and controls no other appliance (Sam, 1 Jan 2027, D720).
- Nothing from an AI is saved without a person confirming it.
- Makes and models of equipment, preferences, needs and a child's name never reach the public repo.
- Master recipes are not changed by a single meal's adaptations.
- A recorded gap is shown as a gap, never filled with a guess.
- Adding a recipe from a photo or a link, filing it and finding it never require planning, timers, people or the kitchen list (spec section 4.0).
