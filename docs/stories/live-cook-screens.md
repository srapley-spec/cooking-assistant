# Story: the live cook, on the screens

Item 13 of [the build](slice-1.md) and the screen side of item 16. The server side is in [live-cook-server.md](live-cook-server.md). Status: built, reviewed and merged. Not deployed, and not tried on a real device.

## Done when

- One screen shows every timer that still matters, job by job, the soonest first (D560), each saying what to do when it ends and where its time comes from: the clock or a probe (F7).
- A timer opens its steps where it is. On an iPad the step opens beside the whole meal, and its buttons stay in reach while the lists scroll.
- Any step can be marked done, skipped, undone or, for a running timer, given more time (F6).
- The meal can be moved later or earlier, and a timer added (F5).
- Probe temperatures are plotted with their targets and the forecast (F8). With no forecast it says to check by hand.
- Each oven is shown against what the step needs. Nothing sets an oven (F9).
- Away, or when the house goes quiet, temperatures are typed in, and away hides ovens and the kitchen speaker (F11).
- What the voice assistant changed is marked until a person keeps or undoes it.
- Before any timer it says when food being kept hot has cooled too far, what no longer works, and how late the meal is, with one button to move it by that much. If nobody has set the lowest temperature for hot food, it says there will be no warning.
- The row of stages leads from the cook to the meal's other screens and back, on a phone and an iPad, without disturbing the cook (D175). Opened for a meal that has not been started, it lists the steps and one button to start (D176).
- Finished steps stay in the list where they were, smaller and marked done, and can be opened, read and taken back. A switch above the list folds them away instead, and the device remembers it (F49, D550 to D553).
- With no signal the page still opens, times still count down, and marks are kept and sent later (F12). A step marked done then is not announced, here or by the locked phone.
- An alert is announced once by a page that is open: with a sound, or in words where "Read instructions out loud" is on (F52). The Worker is told only if it was really said (F10).

- A cook of one dish is one list at any width, at the cook's own pace (F65, D800 to D807): what to get out, then every step in an order that never changes, each with its own Done. A timer waits for its Start button, stays where it is while it runs, and says what to do when its time is up. Probes and the message about no readings show only where a step is cooked to a temperature. Cooked through with two real recipes before release: see "Cooked through" below.

## Not in this story

- **Last time's curve** behind this one. The plot can draw it, but nothing supplies it yet.
- The hand-off to a voice assistant (item 17), and the debrief itself (item 19). A finished cook links to it on a page that was open when the cook ended, and Home offers it afterwards.

## Limits

- With no signal, marking a step done before a late forecast leaves the later steps on that forecast. The Worker goes back to the plan instead. Until the signal returns, those times and their alerts can differ by several minutes (the reviewer measured up to 9), and one state from the Worker puts them right.

## Choices made here, pending Sam

- Decisions D800 to D807 in [one-dish-at-your-own-pace.md](../decisions/one-dish-at-your-own-pace.md): which cooks run at their own pace, and what that takes away.
- Decisions D130 to D133 in [decisions.md](../decisions.md).
- On the iPad, unfinished steps are listed by the time shown on their row, so a joint moves down the list as its forecast slips. Finished steps keep their place among them. When they are folded away instead, they come first and only the last two are shown.
- An iPad held upright was never drawn. It has two columns, with the temperatures and controls below.
- Finishing a cook asks once: save it or delete it (D730, [ending-a-cook.md](ending-a-cook.md)). Until 1 Jan 2027 it asked "Finish now" under a warning that it could not be undone.
- The minutes offered for running late, and the other numbers, are in `packages/site/src/config/cook.json`.

## Not known

- Whether the service worker runs inside the iPhone and iPad app ([interfaces.md](../interfaces.md) section 13). If not, opening the app with no signal fails there. A cook already open still carries on.
- Whether a browser says an alert aloud when nobody has touched the page. Browsers may refuse. The page then does not claim to have spoken, so the kitchen speaker still does.
- WebKit, the engine of every iPhone and iPad browser, was not available where this was built. The browser tests ran in Chromium only.
