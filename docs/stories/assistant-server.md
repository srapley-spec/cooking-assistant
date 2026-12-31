# Story: the assistant in the app, and what comes after a meal (server side)

The Worker's part of build items 14 and 18 of `slice-1.md`. Status: built, awaiting independent review. Tested against the local Workers runtime, a fake GitHub and a scripted stand-in for the model. It has never talked to a real model or to GitHub.

## Acceptance criteria

- A link, a photo or a description becomes a draft that a person checks. Nothing is saved until they confirm it, and what is saved is what they corrected it to (F14).
- Whatever the source did not say, and every safe temperature the model wrote down itself, is flagged (F14, N5).
- A change to a meal or a recipe is shown as before and after with a reason. When a step or an ingredient is replaced whole, every field that differs is shown, and a change that would read the same before and after is refused. Accepting changes only its target; rejecting changes nothing (F15).
- A proposal is refused if it lowers a safe temperature or breaks the need of somebody who is eating, both when it is made and when it is accepted (F15, F16, N5).
- "Robin likes carrots soft" becomes a preference without the model hearing a name (F16, N3).
- Hearts are per person. Feedback is kept against a menu, course, recipe or step, and a part's shows on every dish that uses it (F17).
- The public record of a cook has real times, temperatures, gaps and the version of every recipe used. Words and photos are in it only if ticked, and what is committed is exactly what was previewed: if anything changed in between, publishing is refused until somebody looks again (F18).
- Every answer from the model ends in a draft, a proposal or words (N6). The monthly cap is checked before each request (N13).
- Talking a meal over is told how the cook went: when each step was meant to end and when it was ticked, and what the probes read (F45, D522). It backs up what the person said, and suggests nothing by itself.

## Not in this story

- The screens.
- Changes to food-safety temperatures, which are a person's own edit in the data repository.

## Known limits

- A step's end is when somebody ticked it, which can be later than it was done. When a step began is known only in a record written up by hand.
- **Cloudflare's free plan may be too small for the assistant.** It allows 10 ms of processing a request, and stops a request that goes over it often. Waiting for Claude does not count, but preparing photos and reading the answer do. Nobody has measured this on Cloudflare. The paid plan is $5 a month and allows 30 seconds.
- The connection to Claude is tested against made-up replies only. How well it reads a recipe, how long it takes and what it costs are unknown until there is a key.
- A cook's record is made from its plan as it is when published. Editing the plan between cooking and publishing would change what the record says was planned.
- Publishing cannot be undone from the app. Removing a photo in the app does not remove a published copy.
- The privacy check finds equipment makes and private fields. It cannot recognise a person's name in a note, which is why notes need a tick.
- Only JPEG photos are accepted, up to six for one recipe. The screens resize and convert before sending. Reading photos has been tried on the local server only.
- Some websites refuse to be read by a program. The answer then asks for the text to be pasted instead.
- What a person types to the assistant is sent to the model as typed, except names in the preference job. Names are recognised only if the person or group is listed.

## Needs Sam

- `MODEL_API_KEY`, for Claude (D110). Until then every answer is a marked example that cannot be saved.
- A token for the contents of the data repository only (`GITHUB_DATA_TOKEN`). The repository exists and `DATA_REPOSITORY` names it. Until there is a token, recipes, menus and records cannot be saved.
