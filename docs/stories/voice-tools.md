# Story: the voice connector's full tool list

Finding a recipe and sending back several changes are in `talk-a-recipe-over.md`.

Build item 19 of `slice-1.md`. Status: built, reviewed and merged. Contract: `interfaces.md` section 3.

## Acceptance criteria

- The connector offers exactly the tools in the contract, and none confirms, deletes, reads a secret or reaches the house.
- A step marked, a timer changed or a schedule moved by voice applies at once, is marked as the assistant's, and can be undone without disturbing anything a person did since.
- Notes, feedback, tastes and recipe changes by voice change nothing until a person accepts them in the app (N6).
- A recipe change that lowers a safe temperature is refused, and the assistant is told why.
- Notes and feedback are about the cook in progress, or else the last meal cooked. Prep done since for another meal is not taken for it.
- The kitchen list is given only to a signed-in person's assistant.
- A photo of the food is kept at once with the cook in progress, or the last one, without where it was taken. It is private, and becomes the picture of its dish.
- Ending the cook by asking does what ending it in the app does, and publishes nothing. Steps nobody confirmed stay unconfirmed.
- Every refusal reaches the assistant in words it can read out.

## Not in this story

- Changing one meal's plan by voice (D151).
- Showing a schedule move on the screens, where a person confirms or undoes it.

## Known limits

- A photo sent by an assistant has no small copy, so lists show it whole.
- The assistant has to send the whole photo as text, and some apps allow it only a small one. Nobody has yet sent a large one from a real assistant. One too large for the connector is refused before the tool sees it, so not in words.
- An assistant can end a cook but not start it again, and can add a photo but not remove it. A person removes a photo in the app.
- A step that has been marked does not move with the schedule. Undoing the assistant's mark puts the step where the schedule has moved to. Taking a mark back by pressing undo on the step itself, or asking the assistant to, does not: the step keeps its old planned time.

- If the assistant moves the schedule earlier, so that a step's new time has already come, a later move treats that step as begun and leaves it. Undoing the first move then puts it back without the second. The app cannot know whether it really began.

## Not proven

Tested in Cloudflare's local runtime, through the real sign-in, with an invented assistant and a fake GitHub. Nothing has been tried with Claude or ChatGPT (T5).

## Needs Sam

Nothing for this story beyond T5.
