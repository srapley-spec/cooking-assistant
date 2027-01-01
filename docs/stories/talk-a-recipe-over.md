# Story: change a recipe in Claude or ChatGPT

Feature F60. Sam, 1 Jan 2027: "I might want to put it into chat mode and talk it through what's in the cupboard, and it would need to amend the recipe and write it back to the app."

Status: built, for a saved recipe and for one that is not saved yet.

## Done when

- A chat finds a saved recipe by its name or by an ingredient, with nothing being cooked.
- It can see what was seen in the cupboard, and when, and what is in the freezer.
- It sends every change as one set, such as a swapped ingredient with the steps that follow from it. If one cannot be made, none is kept, and the chat is told which and why.
- The set waits on that recipe's "Change this recipe" page, with the same before and after, warnings and two buttons as a change asked for in the app. The chat gives the address of that page.
- A new set takes the place of the one that is waiting. The chat can read the waiting set first, so a conversation can be picked up again.
- A recipe that is not saved yet is changed at once. It shows what was changed, can be put back, and is still saved only by a person. A change to a draft that has moved on since it was read is refused. The chat is not given what was said about the draft in the app, and sees a made-up id in place of a name from People.
- Everything an assistant may not do to a recipe in the app, it may not do from a chat.

## Known limits

- A draft that is open in the app while a chat changes it shows the change when it is opened again.
- It changes the recipe for next time, not a meal that is planned or being cooked (D151).
- The cupboard is a list of what was seen on one day.
- What somebody cannot eat is not told to the chat. The warnings beside each change are for the person to check before saying yes.

## Not proven

Tested in Cloudflare's local runtime with an invented assistant. Whether ChatGPT calls these tools, and whether either does in voice mode, is not known (T5).
