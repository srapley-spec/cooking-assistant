# Checks

Every check is a script that runs the same way on a laptop and in GitHub Actions.

| Command | Does |
|---|---|
| `npm run check` | Every check |
| `npm run check:changed` | The checks that the paths changed since `origin/main` need |
| `npm run check:one -- lint privacy` | The named checks |

`config/checks.json` lists the checks, and which paths need which (`docs/test-plan.md` section 5). A path no rule covers runs everything. `config/limits.json`, `config/privacy.json` and `config/programs.json` hold the values the checks use; none is written in code.

- `lib/`: what a check is given (`Repository`) and what it returns (`Problem[]`).
- `checks/`: one file per check. Each is a function from a repository to a list of problems, so its tests use an invented repository in memory.
- `try/`: `npm run try` runs the whole app on one computer with invented recipes, without any account or secret.
- `icon/`: `npm run generate:icon` draws the pictures of the icon listed in `config/icon.json` from the design tokens. Run it after changing the icon or a colour it uses.
- `real-assistant/`: `run.ts` is started only by the `real-assistant` workflow. It asks the real model and spends money, within the cap in `tests/real-assistant/budget.json` (`docs/stories/real-assistant-checks.md`).
- `simulate/`: `node tools/simulate/written.ts <folder>` says what in a folder of recipes would leave a cook to guess (`tests/simulate/README.md`).
- `deploy/`: decides whether a commit of `main` may be deployed, and signs and uploads the app.
- `merge/`: decides whether the pipeline may merge a pull request. The decision is a pure function; `github.ts` is the only file that talks to GitHub.

Some checks compare with `main`. Set `BASE_REF` to compare with another branch. A pull request's description is read from `PR_BODY`; without it, put lines such as `Docs: none — <reason>` in a commit message.
