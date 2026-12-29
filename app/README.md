# The iPhone and iPad app

A thin frame around the site: one web view and what a web page cannot do for itself. It has no screens and no recipe logic. The contract with the site is `docs/interfaces.md` section 13.

| Folder | What |
|---|---|
| `FrameKit/` | Every decision the frame makes: bridge messages, which alerts to schedule and say, which pages to answer. No Apple interface framework, so it builds and is tested on Linux too |
| `CookingAssistant/` | The app: the web view, and the device behind FrameKit's protocols |
| `ShareExtension/` | What the share sheet shows, and nothing else |
| `SharedItems/` | Reading what another app shared. Built into the app and the extension |
| `CookingAssistantTests/` | Tests that need a simulator |
| `Config/` | Settings. Nothing in code names the site, the bundle or the team |

## Checking it

`bash app/check.sh` on a Mac with Xcode runs everything. Elsewhere, `swift test --package-path app/FrameKit` runs the package's tests; without Swift installed, use the official image:

```
docker run --rm -v "$PWD":/repo -w /repo swift:6.2-noble swift test --package-path app/FrameKit
```

## Face ID and links

`Config/App.entitlements` ties the app to `SITE_HOST` twice: `webcredentials`, without which the site's passkeys do not work in the web view, and `applinks`, so that an invite opens here and not in Safari. Three things have to agree:

- the app's identifier at Apple has the "Associated Domains" capability;
- the Worker serves `/.well-known/apple-app-site-association`, which it does once `APNS_TEAM_ID` and `APNS_TOPIC` are set;
- that file was there when the app was installed or last updated, because that is when iOS reads it.

No test here can prove either: both need a real device and the real host.

## Building a release

Three settings in `Config/Shared.xcconfig` are placeholders. The release passes the real ones to `xcodebuild`: `SITE_HOST` (the host the Worker serves the site from, no `https://`), `APP_BUNDLE_IDENTIFIER` and `DEVELOPMENT_TEAM`. Not `PRODUCT_BUNDLE_IDENTIFIER`: that would give every target the same identifier. In the Apple developer account the share extension has an identifier of its own (the app's, then `.share`), and both have the App Group `group.` followed by the app's identifier. The `release-app` workflow does this and raises `CURRENT_PROJECT_VERSION` each time (`docs/stories/pipeline.md`, "Releasing the app").

`bash app/archive.sh <where>` on a Mac makes the same build with the placeholders, and needs no account.
