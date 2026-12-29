# Story: signing in with Face ID or Touch ID

Sam, 29 Dec 2026: "Can we signin using face id?", and "yes" to passkeys. Status: the server's part and the screens are built. So are one-time invites. So is the app's setting. Nothing has been tried on a real device.

## Acceptance criteria

| | Proved by |
|---|---|
| A passkey signs a new device in as the person it belongs to | `packages/worker/api/passkeys.test.ts` |
| Somebody signed in can let in another person or a shared screen, once, without the code being typed there | `packages/worker/api/invites.test.ts`, `tests/browser/invites.spec.ts` |
| An answer from another site, for another site, without a face, finger or passcode, late, or used twice signs nobody in | the same |
| Adding a passkey needs a recent sign-in or the household code, and wrong codes count towards the one limit | the same |
| The household code works as before, with or without passkeys | the same, and `devices.test.ts` |
| A person can see and remove passkeys and devices in one place | `tests/browser/passkeys.spec.ts`, `packages/site/src/session/devices-view.test.ts` |
| A device with no passkeys, such as an older browser, is offered only typing: a number from a signed-in phone, or the code | `tests/browser/passkeys.spec.ts` |
| Where there are passkeys, they are offered first and typing is one press away | the same |
| One page, opened from the picture on Home, has the person's picture, their options (how they like things, and list or cards in Recipes), Face ID, inviting, and signing out | `tests/browser/passkeys.spec.ts`, `tests/browser/home.spec.ts` |

## What is known about each device

- **iPhone, iPad and Mac, in Safari:** passkeys are supported, and iCloud Keychain shares them between one person's devices.
- **Inside the iPhone and iPad app:** Apple's [Supporting passkeys](https://developer.apple.com/documentation/authenticationservices/supporting-passkeys) says a web view can use them once the site is one of the app's associated domains. The app needs that setting, the Worker has to name the app, and the app's identifier at Apple needs the "Associated Domains" capability.
- **HomeView:** unknown. Nothing published by Apple that was found on 29 Dec 2026 says whether its Safari has passkeys. It signs in with the code, or with a number made on a signed-in phone.

## Not included

Offering a passkey by itself in the code's box, and approving a voice assistant with one: its page still asks for the code.

## Needs Sam

The app's signing workflow (issue 6) has to include the "Associated Domains" capability. `APNS_TEAM_ID` and `APNS_TOPIC` have to be set, as they already do for notifications.
