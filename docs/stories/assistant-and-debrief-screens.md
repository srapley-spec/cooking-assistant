# Story: the assistant and debrief screens

The screens for build items 14 and 18 of `slice-1.md`. Status: built, awaiting independent review. No model is connected, so every reply is a fixed example and says so.

## Acceptance criteria

- A link, a photo or a description makes a draft, never a recipe. A photo is made smaller first, which also removes where it was taken (F14).
- The draft is shown beside its source. Every line can be corrected, an ingredient added or removed, and what the assistant was unsure of is marked on its line. Nothing is saved until a person presses Save. If saving is refused, the reason is shown on the line it is about (F14).
- Asking for a change to a meal brings back proposals, each with before, after and why. Nothing changes until one is accepted. One that has gone out of date says so (F15).
- A question about a step is answered beside the step, from a plan or from the cook under way.
- After a meal: a heart each, a line and a photo, for the whole meal or one dish. Then a conversation, whose proposals are accepted or rejected (F17).
- What nobody noted on the day is shown as a gap. An answer is kept as a note; the record is not altered.
- A cook is made public only after a second tap. Feedback, notes and each photo are left out unless switched on. Since 1 Jan 2027 this is folded away under "Make it public", because a cook is kept without it ([ending-a-cook.md](ending-a-cook.md)).
- The exact public record for the choices as they stand is on the screen, and nothing can be published until it is. It is fetched again whenever a choice changes or something is saved.
- Words that could not be saved stay in the box, and a failed refresh does not clear the page.
- A made-up draft or proposal is marked as an example and cannot be saved.
- If the assistant fails or its allowance is spent, the person's words are still in the box.
- Everything works on phone and iPad, in light and dark, with no accessibility faults.

## Not in this story

- What the server does with these requests, and the model behind it.
- The buttons that open "Ask about a step" from the plan and the cook, which those screens own.
- Whether Claude and ChatGPT accept opening words from a link. That is device test T9; the words are shown so that they can be typed.
- The "draft ready" notification.

## Needs Sam

The model's key, before any reply is real.
