# The iPhone and iPad app

A thin frame around the site: one web view and what a web page cannot do for itself. It has no screens and no recipe logic. The contract with the site is `docs/interfaces.md` section 13.

| Folder | What |
|---|---|
| `FrameKit/` | Every decision the frame makes: bridge messages, which alerts to schedule and say, which pages to answer. No Apple interface framework, so it builds and is tested on Linux too |
| `CookingAssistant/` | The app: the web view, and the device behind FrameKit's protocols |
| `ShareExtension/` | What the share sheet shows, and nothing else |
| `SharedItems/` | Reading what another app shared. Built into the app and the extension |
| `CookingAssistantTests/` | Tests that need a simulator |
| `CookingAssistantUITests/` | A page shared from the simulator's own Safari |
| `Config/` | Settings. Nothing in code names the site, the bundle or the team |

## Checking it

`bash app/check.sh` on a Mac with Xcode runs everything. Elsewhere, `swift test --package-path app/FrameKit` runs the package's tests; without Swift installed, use the official image:

```
docker run --rm -v "$PWD":/repo -w /repo swift:6.2-noble swift test --package-path app/FrameKit
```

## Building a release

Three settings in `Config/Shared.xcconfig` are placeholders. The release passes the real ones to `xcodebuild`: `SITE_HOST` (the host the Worker serves the site from, no `https://`), `APP_BUNDLE_IDENTIFIER` and `DEVELOPMENT_TEAM`. Not `PRODUCT_BUNDLE_IDENTIFIER`: that would give every target the same identifier. In the Apple developer account the share extension has an identifier of its own (the app's, then `.share`), and both have the App Group `group.` followed by the app's identifier. The `release-app` workflow does this and raises `CURRENT_PROJECT_VERSION` each time (`docs/stories/pipeline.md`, "Releasing the app").

`bash app/archive.sh <where>` on a Mac makes the same build with the placeholders, and needs no account.
