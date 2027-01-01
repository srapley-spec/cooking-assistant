# Story: write a new recipe in Claude or ChatGPT

Feature F73. Sam, 1 Jan 2027: "Can I also just talk to Claude or ChatGPT and tell it what I've got and what I want to do? It then creates the recipe, and then it then pushes that into the app as a recipe that I can follow."

Status: built. Changing a recipe from a chat is in `talk-a-recipe-over.md`.

## Done when

- A chat can ask how a recipe is written for the app and what there is to cook with: equipment, cupboard, freezer, how things are liked, and the safe temperatures.
- It sends a whole recipe. One that fails a check that would refuse the app's own assistant is not kept, and the chat is told what to put right.
- The chat asks how much to make, for so many people or from one ingredient there is, and cannot send a recipe without the answer. The recipe has to fit it.
- One that passes is a draft in the app, and the chat gives its link. Nothing is saved or public until a person saves it.
- A step that leaves out the oven or its setting is sent back to the chat to put right, and marked on the draft until it is.
- If it has something in it that somebody at home cannot have, the draft says so, and says who. The chat is told neither.
- The draft can be talked over and changed, in the app or in the chat, as any draft can.

## From the link to cooking

Five taps: the link, Save, Cook this, Cook it now, Start the cook.

## Known limits

- The chat is told to ask whether anybody cannot have something. Whether it does is up to the chat.
- It is not told what was said about past meals, because people say there who cannot eat what.
- Sending the same recipe twice makes two drafts.

## Not proven

Tested in Cloudflare's local runtime with an invented assistant. Not tried in Claude or ChatGPT, where the rules are long and a chat may not keep to all of them. What it sends is checked either way.
