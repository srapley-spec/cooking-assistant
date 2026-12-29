# A file for each subject

New decisions go here, one file for each subject, so that two pull requests never clash. `../decisions.md` holds the earlier ones, which are still in force. Name the file after the subject, such as `faces.md`:

```markdown
# Decisions: faces on the screens

| Id | Decision | Why | Status | Replaces |
|---|---|---|---|---|
| D999 | What was decided | Why, and what it costs | Proposed by Claude | Nothing |
```

- Status is what `../decisions.md` says at its top. Only Sam reverses a decision marked **Sam**.
- Ids are never used twice. Take a free block of ten: search `docs/` and the open pull requests for the number first.
- When a decision changes one that is written somewhere else, name the old id under Replaces, and say so beside the old one.
- Public: nothing about the household.
