# Story: the app frame

Items 5, 6 (app side) and 6a (app side) of `slice-1.md`. Status: merged on 28 Dec 2026 (pull request 5). Its tests pass on the Mac runner. Not on any device yet: build 1 reached TestFlight on 29 Dec 2026 (issue 6).

## Acceptance criteria

| | Proved by |
|---|---|
| The app shows the site and nothing else; other addresses open outside it | `SitePolicyTests` |
| The page fills the screen, and the site keeps its own content clear of the clock, the camera and the line at the foot (`--covered-*` in `packages/site/src/styles/layout.css`) | `tests/browser/covered-edges.spec.ts`, in Chromium only. It compares what can be seen where the clock is, at the top and scrolled |
| The bridge answers only the main frame of a page on the site's origin | `SitePolicyTests`, `SitePageTests` |
| Every bridge method and event matches the fixtures the site is tested against | `BridgeContractTests` |
| At most 60 pending alerts, the soonest first, replaced as a whole | `AlertCoordinatorTests` |
| With a cook active each alert is spoken once, at its time, and reported; if it cannot be spoken its notification sounds | `AlertCoordinatorTests` |
| With the voice off, which is how it starts, each alert makes a sound once and nothing is said; turning it on or off counts for alerts already scheduled | `QuietAlertsTests`; that it is off at first, `AppSettingsTests` |
| A push refetches the alerts with the device's own sign-in, without web code | `PushTests` |
| An unreachable server leaves the schedule alone; no cook, or no sign-in, clears it | `PushTests` |
| The sign-in token is kept in the Keychain, readable when locked, on this device only | `KeychainSessionTests` for keeping it; the locked case is T2 |
| A list is added to Reminders whole or not at all | T4. The code that writes has no automated test, because tests do not write to Reminders |

## Sharing a recipe into the app

| | Proved by |
|---|---|
| The share sheet offers the app, and a page shared from Safari is kept | Not proven: only on a device, below |
| The app carries the extension, and both are signed for the folder they share | `SharedItemsTests`, `app/archive.sh` |
| A link is preferred to the title or picture that comes with it; a photo is made smaller and loses its location; text is kept as it is | `SharedItemsTests` |
| Several shared things are kept in order, and a damaged one does not block the rest | `ShareInboxTests` |
| The page is told, and takes each thing once | `SitePageTests`, `BridgeContractTests` |
| Add a recipe opens with it filled in, sends nothing by itself, and never replaces what is being typed, or leaves a cook, a draft or signing in | `tests/browser/share.spec.ts` |

One photo at a time, until Add a recipe can send several.

## The icon

Three cartoon heads together above a pot with its lid on and a heart on it, Sam's idea and approved by him on 29 Dec 2026 (D300). `packages/site/build/app-icon.ts` draws it in three appearances: light, dark and tinted. `npm run generate:icon` writes the pictures the app keeps, listed in `tools/config/icon.json`; `tools/icon/pictures.test.ts` checks their size, that none is see-through, and that the app lists each one. Not seen on a device: how the system cuts and shades it, and whether the dark and tinted pictures are used as drawn.

## What only a device can show

T2 (speech while locked, for hours), T3 (notifications arriving), T4 (Reminders, and their order). They go on `docs/physical-tests.md` when Sam has a build. With the voice off: whether the sound is loud enough, and is heard with the phone locked and on silent. Also to look at then: whether other audio returns to its volume after an alert, and whether the app opens without a network. For sharing: a page from Safari and a photo from Photos. An automatic test through the simulator's own Safari was tried and taken out, because the simulator could not open Safari's menu, and on the Intel machines could not always start.

## Not included

Signing and TestFlight: "Releasing the app" in `pipeline.md`. The server's side of pushes and alerts is in the Worker's stories.
