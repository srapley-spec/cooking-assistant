# A file for each feature

What Sam or Laura asked for, and the tests that prove it still works (development rule 11.3). One file each, so that two pull requests for two features never clash. `docs/features.md` holds the ones not moved here yet. A feature in both places has the tests of both.

`F99.md` would be:

```markdown
# F99: What it does, in a few words

Asked for: Sam, 1 Jan 2027

- `tests/browser/example.spec.ts#the name of the test`
- `packages/core/src/example.test.ts`
```

- The file is named after the id. Take the next free one: look here, in the table, and in the open pull requests.
- Each test is a path, or a path, `#` and the name of the test.
- Checks fail if a listed test disappears. Taking out a feature or one of its tests needs `Removes feature: <id> — Sam approved <date>`.
- These files are not under `docs/`, because most of that folder is exempt from independent review and this is not.
