# A file for each release note

Every pull request that releases something adds one file here (development rule 16), so that two of them never clash. Name it after what changed, such as `recipes-as-cards.md`:

```markdown
Change

- Recipes can be shown as cards as well as a list.
```

- The first line is `Change` or `Fix`. Then one line for each, in the words of the person using the app.
- Public: nothing about the household.
- To change a note that is still in `../release-notes.md`, change it there.
- When a version is released, its notes are gathered into `../release-notes.md` under that version, and the files here are removed.
