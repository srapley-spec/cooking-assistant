# Decisions: real assistant checks

| Id | Decision | Why | Status | Replaces |
|---|---|---|---|---|
| D870 | The checks ask the real model to write a recipe for each kind of meal only when the assistant's instructions change, or when somebody starts it | Sam, on a card, 1 Jan 2027: "When its instructions change", not on every merge | Decided by Sam | Nothing |
| D871 | Tests spend no more than $5 a month on the real model | Sam, 1 Jan 2027: "No more than $5 a month in tests" | Decided by Sam | Nothing |
| D872 | The cap is a hard stop worked from real usage: a run never starts if it could take the month past the cap, one run has a ceiling of $1.50, every call is let through only if its worst case fits, and a run with no record of its cost counts at the ceiling | An estimate can be wrong in the run's favour. Counting the unknown at its worst cannot | Proposed by Claude | Nothing |
| D873 | Each run's cost is kept in the name of an artifact of that run | The checks may write nowhere in the repository, and a name needs no download to read | Proposed by Claude | Nothing |
| D874 | The key for the checks is its own key, in an environment only `main` can use, and the run is never on a pull request | The repository is public. A pull request must not be able to read the key or spend with it. The price: a change is judged after it merges | Proposed by Claude | Nothing |
| D875 | A failed run is a report and holds up no merge or deploy | The real model varies from day to day, so a red run is not proof that a change broke something | Proposed by Claude | Nothing |
