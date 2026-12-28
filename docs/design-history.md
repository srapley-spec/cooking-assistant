# Design history

How the design changed on the way to `spec.md`, kept so that nobody re-opens a question that has already been settled or rediscovers a dead end. This is background. Build from `spec.md`; the decisions in force and their reasons are in `decisions.md`.

The design was worked through in one day, 28 Dec 2026, between Sam and Claude. An earlier, longer version of this file recorded every step with quotes; it was cut down on the same day to what is relevant, because the repository is public.

## What was tried and replaced

| First position | What replaced it | Why it changed |
|---|---|---|
| A built-in voice assistant in the app. | Voice through the cook's own Claude or ChatGPT app, connected to the app's server. | Sam only wanted to talk to it, already has both apps, and uses voice mode. |
| The assistant gets a one-off copy of the recipe when cooking starts. | A live connection that can read timers and probe readings and act on them. | Sam wanted temperature and timing data passed to the assistant so it could guide the cook. |
| No AI in the app at all; capture, planning and feedback all happen in the assistant's own app. | An assistant inside the app for text jobs, called through the server. Voice stays outside. | In the first clickable prototype every such job meant leaving the app and coming back. Sam asked whether the app could ask the model directly. |
| Everything the app stores is public, including the kitchen equipment list. | The equipment list, people's preferences, plans and live cooks are private. Recipes and finished cook records are public. | Sam chose to keep the kitchen list private at sign-off. Preferences are about named people. An independent review pointed out that a public plan announces a future date and whether the household is away. |
| Photos of food and of people enjoying it, in a private store. | Photos of food only, public. | Sam corrected himself: food only. With no people in them, no private store is needed. |
| Five categories (course, main ingredient, cuisine, time, appliance) and ratings. | Two editable lists (type of meal, time of year) and a heart per person. | Sam: it just needs a heart and feedback, and they would browse by type of meal and time of year. |
| A menu is a flat list of dishes. | Menu, course, dish, part. | Christmas had a starter, a main and several puddings, and even one vegetable's timing is worth perfecting and reusing. |
| One screen listing all recipes. | A Home screen that never lists everything, and a separate Recipes screen. | Sam: the list would fail quickly as the number of menus grew. |
| "Right for now" as a shelf of seasonal ideas. | "Up next": planned meals first, then ideas. | Sam asked how it was filled and suggested combining it with what is planned. |
| A fixed sequence of steps to a meal. | Adjust and shop are optional; any step can be reached at any time. | Sam asked what happens if he doesn't want to adjust, or doesn't want the shopping list. |
| A feedback form after the meal. | A conversation with the assistant that produces proposed changes, plus a heart, a note and photos. | That is how they already debrief a cook. |
| A step-by-step "cook mode" for one dish, and a separate "live" screen. | One cook screen showing everything; steps open inside each timer. | Sam: the single-dish screen looked like a separate step, and the cook should show everything going on. |
| The iPad as a display that follows the phone; some jobs phone-only. | The same functionality on both. | Sam corrected it directly. |
| The HomeView shows a recipe page. | The HomeView shows the current step and the next step. | Sam's instruction. |
| Phone alerts only. | Phone alerts, with the kitchen speaker as a fallback when no device has spoken. | Sam's idea, with the condition that it is tuned so it does not become irritating. |
| The app assumed the house. | An away mode. | Sam: it must work when the house's infrastructure is not present. |
| Run every device test before building anything. | Build, with the device risks first. | Sam: none of them can be validated without a build. |
| Web first, with a native shell later. | A thin Swift frame around the web screens from the start. | Sam asked why not Swift. A frame gives reliable alerts, speech and Reminders while screens still change by merging. He already releases apps through TestFlight. |
| A reduced first version. | Build the whole design in one go and show it to Laura. | Sam's decision. |
| A single file prototype as a starting point for code. | None of the prototype's code is reused. | Sam's rule: properly split up, maximum reuse, nothing hard coded. |

## What was learned about the platforms

These shaped the design. Each is marked as observed or inferred, with the date, because they will go out of date.

**HomeView** (observed in press coverage, October to December 2026, not on the device):

- No App Store and no way to install a third-party app. Third-party apps reach it only through CarPlay, and only audio and video apps.
- Safari is built in. On a recipe page it offers a cooking mode: ingredients as a checklist, steps as cards, timers from the step text. A recipe can be handed over from an iPhone.
- Which sites the cooking mode recognises is not publicly clear. Inferred, medium confidence: standard schema.org Recipe markup will trigger it.
- Consequence: on HomeView the app can only be a web page. This is the main reason the app is web based.

Sources: [Engadget on HomeView apps](https://www.engadget.com/2294307/how-homeview-apps-work-what-carplay-have-to-do-with-it/), [AppleInsider on HomeView for developers](https://appleinsider.com/articles/26/11/02/homeview-os-is-more-locked-down-for-developers-than-we-thought), [heise on the Safari recipe mode](https://www.heise.de/en/news/Apple-HomeView-includes-a-Safari-browser-with-a-recipe-mode-11501960.html), [MacRumors on kitchen features](https://www.macrumors.com/2026/10/13/homeview-for-kitchen/).

**Probes** (observed 28 Dec 2026): The probes' maker publishes no open interface, and Safari gives web pages no Bluetooth, so a page cannot read the probes itself. Community Home Assistant integrations read them locally from its base. That is why readings come through Home Assistant.

**Timers on a phone** (inferred, high confidence, untested): a web page cannot sound an alert once the phone is locked, and is suspended when the user switches to another app. So the server sends a notification as the backstop, and the kitchen speaker covers the case where no device spoke.

**Voice assistants** (inferred, medium to high confidence, untested): a voice assistant speaks only when spoken to, so it cannot announce a timer unprompted. Whether Claude or ChatGPT will call a custom connector in voice mode is not known.

**Reminders** (inferred, high confidence): a web page cannot write to the Reminders app. An Apple Shortcut can.

**Model API** (checked 28 Dec 2026): the Claude API is billed separately from a Claude subscription, though Anthropic's help pages say some plans include monthly API credits. Claude's API pricing listed no voice interface; OpenAI's API has one.

## Tests proposed along the way

The original list had eleven device tests. Eight survive as T1 to T8 in `spec.md` section 13. Two more are added there as T9 and T10: opening Claude or ChatGPT from the app with a request already written (needed by the hand-off card), and one announcement on the kitchen speaker over music at a set volume.

## The independent review

On 28 Dec 2026 an independent reviewer read the whole repository against Sam's outline requirements. It found that the first version of these documents could not be built from unaided. Its main findings, and what was done:

| Finding | Outcome |
|---|---|
| The repository contained an equipment list and other household detail. | Removed, and this file was cut down. |
| The pipeline and toolchain were named but not specified. | `stories/pipeline.md` and `spec.md` section 11. |
| The sign-in design contradicted itself. | Rewritten in `interfaces.md` section 2. |
| The recipe format could not express a real meal, and the timeline had no method. | Schema extended, invented examples added, `timeline.md` written. |
| Plans in a public repository reveal when the household is away. | Plans and live cooks made private. |
| The voice connector's tools changed the cook at once, against "nothing is saved without a person confirming". | The rule is restated in `spec.md` section 2: live cook actions are immediate and marked; stored recipes and records need a confirm. |
| The test plan was larger than a two-person app warrants. | Kept as the full list, with a required core marked in `test-plan.md`. |
| The first slice was too heavy. | Reordered: device risks first, as small spikes inside the one build. |
