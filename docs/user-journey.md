# Recipe App: user journey v0.7

Draft for Sam's review, 28 Dec 2026. Written against the Cartref Recipes design system and worked through with the Christmas 2026 record. Part names in **bold** are patterns in the design system. This version follows the decisions signed off on the evening of 28 Dec (design doc D24 to D37): the adjust step, plan steps with status, one hand-off pattern, the debrief conversation, hearts, away mode and the kitchen speaker. v0.7 adds the later decisions of the same evening (D38 to D46): Home, the hierarchy of menu, course, dish and part, people and preferences, the assistant inside the app, optional steps, one cook screen, and the iPad and HomeView layouts.

## Who and where

- **Sam and Laura.** Either can capture, plan, cook and give feedback.
- **iPhone and iPad**: the same functionality on both (D45). Expected use: choosing and voice on the phone; the iPad on a stand as the kitchen display, showing the whole meal, the step in front of you and the probes side by side. This matters most for complex meals.
- **HomeView in the kitchen**: a page in Safari showing the current step and the next step (D46).
- **The assistant, in the app**: for text jobs (adjusting a meal, adding a recipe, turning a debrief into proposals, people's preferences, a question about a step) the app asks a model directly through the Worker (D41). You stay on the screen.
- **The assistant, by voice**: while cooking, each person's own Claude or ChatGPT in voice mode, connected to the app. It sees the live cook (timers, probes, forecasts) and can act on it when asked. Neither assistant confirms anything for you.
- **People and how they like things**: people and groups hold preferences (well cooked or crunchy vegetables) and needs (allergies, diets). A plan lists who is coming and the app splits quantities and timers (D40).
- **The kitchen list**: every piece of equipment with its settings, so the assistant can say which to use and how to set it, and the planner can spot clashes.
- **Four numbered wireless probes.** Readings reach the app through Home Assistant, one way.

## The journey

A meal runs choose, adjust, plan, shop, cook, debrief. Adjust and shop are optional, and the step row lets you jump to any step in any order (D42). Every stage is complete in the app. Text help comes from the **assistant card** on the screen you are on. Voice uses one **hand-off card**, always the same: where you are going, what the assistant already has, and what you come back to.

Everything is organised as menu, course, dish, part (D39). A menu is always shown as the parent of its courses and dishes. A dish can be made of parts, each with its own timing, and dishes and parts are reusable in other menus.

| # | Stage | What you do | What you see | Christmas 2026 example |
|---|---|---|---|---|
| 0 | **Set up the kitchen** | Once: check the list of equipment and its quirks. | **Equipment cards**. The list is private to the household. | Main oven, small oven, air fryer, four probes. |
| 1 | **Capture** | Tap **Add a recipe**, say whether it is a web page, photo or voice note, and give the assistant in the app the source. | A notification says the draft is ready. **Drafts to check** shows one waiting. | The pasted Christmas record becomes a draft menu with 11 dishes. |
| 2 | **Confirm** | Check quantities, temperatures and times against the source; fix; save. | **Ingredient rows** with a **status flag** on anything planned or not recorded. Nothing is saved until you say so. | "Potatoes for mash 1.2kg" keeps its **planned** flag. |
| 3 | **Organise** | Accept or change the type of meal and time of year. Tap your heart if you love it. | **Home** shows what is in progress, what is waiting for you, and **Up next**: planned meals first, then ideas for the time of year (D44). **Recipes** opens on every recipe, newest first, and can show menus with their courses and dishes nested. Whatever it shows can be a list or cards to swipe through, one whole recipe at a time (D360). Search is by name, ingredient, source or filing, with filters by type of meal and time of year. | "Christmas dinner": celebration, Christmas. |
| 3a | **Make a menu** | Give it a name, then add dishes to each course from your recipes. | A course called Puddings starts with your puddings. **Save the menu** opens it, ready to plan. | "Easter lunch": soup, a roast, a tart. |
| 4 | **Choose** | Open the menu. Read last time. Say where you are cooking, who is coming, which dishes in which courses, and when you want to eat. | The **last-time banner**, **Home or Somewhere else**, **dish rows** with toggles, the **serve-time control**. | 11 dishes, 9 people, at home, eat at 15:50. |
| 5 | **Adjust** (optional) | Change anything for this occasion by typing to the assistant card, or skip. You can come back at any time. | **Proposals** from the assistant as before and after, each with its reason, to accept or reject. "Nothing received yet" until they arrive. | Proposed: take the rare joint out at a lower temperature, because it rose 10.8°C while resting. |
| 6 | **Plan** | Read the plan; open any step. | **Plan rows**, each with its **appliance tag** and a **status**: not started, due now, under way, done, overdue and not confirmed, or skipped. A step opens to what you need and the method, and can be marked done. Changed steps are marked. | "Prepare batter" opens to the cornflour, eggs and milk and six method lines. |
| 7 | **Shop** (optional) | Look in the cupboard for what was seen there, and tick what you have. Send the rest to Reminders. | **Shopping rows** built from the confirmed plan, and **Send to Reminders**. | 39 items to the "Shopping" list. |
| 8 | **Cook** | One screen for everything going on (D43). Watch the plot and the timers; open any timer to read its steps in place. Say "running late" if you are. | Phone: the **temperature plot**, a tile per probe, and the **timers** job by job under a heading (F50), each opening its steps. iPad: the **kitchen display**, with the whole meal on the left, the selected step in the middle and live data on the right. HomeView: the current and next step. | 14:37: rare joint 42.1°C, forecast to reach target at about 14:49. Vegetables have no probe and show as timers: in, crunchy out, soft out. |
| 8a | **Cook one dish** | Work down the list in your own time (F65). Tick each step on the step. Press Start on a timer when the food goes in. | **You need**, then every step in an order that never changes. A timer stays where it is, counts down, and says what to do when its time is up. No clock times, nothing is late, and nothing done by hand is announced. | A cake: heat the oven, mix, bake, cool. |
| 10 | **Alerts** | Nothing. | The phone speaks the instruction and shows a notification. At home, if no phone has spoken within 10 seconds, the **kitchen speaker** says it once. An unconfirmed timer is chased. | "Take the rare joint out of the small oven." |
| 11 | **Ask** | Talk to the assistant in voice mode, through the hand-off. | It answers from the live numbers and can start a timer or slide the schedule. Anything it changed is marked. | "How is the beef doing?" |
| 12 | **Debrief** | Tap your heart, add a line and a photo if you like. Then talk the meal over with the assistant, typed in the app or by voice. | **From your conversation**: what you said, saved to this cook, and what it proposes to change in the recipes, as before and after. | Keep: the cockerel. Change: the rare joint. |
| 13 | **Refine** | Accept or reject each proposed change. | An accepted change is saved to the master recipe with its reason. | Sam decides on the lower removal temperature. |
| 14 | **Next time** | Open the menu again. | Stage 4, with this year's feedback, timings and probe curves behind the new cook. | Christmas 2027 starts from what 2026 taught. |

## Planning the week (added 29 Dec 2026)

Sam: "we're cooking x on saturday and y on sunday which should then link back to food being bought". Proposed, D190 to D194.

| What you do | What you see | Example (invented) |
|---|---|---|
| Open **Week**. | Seven days from today, each with its meals or "Nothing planned", then anything later. | Saturday: fish pie. Sunday: a roast. |
| Tap **Add a meal** on a day and pick a menu or a dish. | The meal on that day, at its first stage. Who is coming and when you eat are set in Choose. | A stew added to Monday. |
| Look at a meal. | Its six stages with how far each has got, and "4 of 14 in the house". Any stage opens, reached or not. | The roast: plan built, shopping under way. |
| Move or remove a meal. | Moved, it keeps its plan and what was bought. Removed, what was ticked as in the house is kept as spare. | Fish pie moved to Friday. |
| Open **Shopping**. | One list for every meal up to the day you choose. The same food is one line with the total and each meal's share. | Potatoes 2.5 kg: fish pie 1 kg, roast 1.5 kg. |
| Send to Reminders. | Only what is new goes. Where a later meal needs more, the difference is added. | "On the list: 1 kg. Still to add: 1.5 kg more." |
| Come back from the shop. | One button moves everything on the list to "in the house". Or tick a line. | 10 lines in the house in one tap. |

## Finding your way (added 29 Dec 2026)

Sam: "we need to be able to see where you are and go to any step because it isn't necessarily a one way process". Two things are the same on every screen (D191, D194).

- **The bar**: two groups with a line between. Home, Recipes, Add and Ideas are for looking at recipes, adding them and getting ideas. Week and Cook are for buying the food and cooking it. It shows which part of the app you are in, and Add is always marked (D202).
- **The meal header**, on every screen of a meal: back to Week, the day and the meal, the six stages, and a sentence such as "You are looking at Plan. This meal has got as far as Shop." Any stage opens in any order, and looking ahead starts nothing.

Week is the map for more than one meal: every meal on it carries the same six stages.

## Away from home

Choosing "Somewhere else" at stage 4 gives a generic kitchen: one ordinary oven and no steam. The assistant is told the equipment is unknown. Probe timers become "check the temperature" prompts where you type the reading. Oven checks are dropped. Alerts come from the phone only and nothing is sent to the house. A cook that is already loaded keeps running on patchy signal. The cook record is marked as away.

## Doing only part of it

"Cook this" on any recipe cooks that dish alone, now or on a day. A menu's dishes can each be cooked alone, or a few together. Toggling dishes off at stage 4 rebuilds the timeline, the timers and the shopping list for what is left.

## Where it can go wrong, and what the design does

| Risk | What the design does |
|---|---|
| The assistant misreads a quantity when capturing. | Stage 2 is compulsory, the draft sits beside nothing else until checked, and uncertain values are flagged. |
| The assistant gives a wrong number while cooking. | It reads the app's own figures through the connector; forecasts and food safety limits are calculated by the app, and the screen remains the record. |
| The connector is not available in voice mode. | Unverified until test T5. Fallback: a private plain-text page of the live cook that the assistant can re-read. |
| A recipe is written for different equipment. | The assistant adapts it from the kitchen list ("fan 180°C" becomes a setting on a named oven) and the change is shown for you to confirm. |
| Probes drop out. | The tile says when the last reading was; a probe timer falls back to "check by hand" rather than guessing. |
| A timer ends while the phone is locked. | A notification, scheduled on the device or pushed, with the instruction in its text. The app also speaks it; whether that lasts through a long cook with the phone locked is test T2. |
| Wet or floury hands. | Cook mode targets are at least 64px; voice does the rest. |
| Two things need one oven. | Every timeline row names its appliance. |
| Running late. | One control, or one sentence to the assistant, moves every remaining timer by the same amount. |
| Food held warm too long. | The probe tile turns to the safety colour, with the reason, below the hot-holding line. |
| A photo with people in it gets added. | Photos are for food only and the add-photo step says so. A photo can be removed, but it stays in the repo's history. |

## Not yet decided

- Whether each assistant accepts a pre-written request from a link, including a photo (test T9).
- Whether each assistant uses the connection, and saves, in voice mode (test T5).
- One heart each, or one shared heart.
- The starting lists for type of meal and time of year.
