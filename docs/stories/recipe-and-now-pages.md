# Story: recipe page, and the current and next step

Items 2 and 4 of [the build](slice-1.md). Status: built, not reviewed, not deployed.

## Done when

- Each recipe has a page at `/recipes/<id>` that is complete with no script and no sign-in, with schema.org Recipe markup (F22, I11), and a text copy at `/recipes/<id>.txt`.
- Parts are shown inside the dish that uses them. Anything planned or not recorded says so.
- Text in a recipe cannot become markup on the page.
- `/now/` shows the current and next step from the live connection, with the probes, and fits a 1024 by 640 screen without scrolling (F21).
- Done marks the step and can be undone. A tap that did not reach the Worker says so and changes nothing.
- When the connection is lost the steps stay, with the time they were last known to be right. It reconnects by itself.
- A device signs in once with the household code and stays signed in. A revoked device goes back to sign-in.
- Nothing in a screen file but layout.

## Not in this story

- Speaking alerts from the page (item 6), marks made offline (item 13), hearts and photos (item 18).
- Parts of parts: a dish shows its parts, and each part links to its own page.

## Choices made here, pending Sam

- The Cook page has no navigation bar, only a link home, because the prototype's HomeView screen has none.
- A step whose time has passed is flagged in saffron, not the prototype's red. The design system keeps red for food safety only.

## Needs Sam

Device test T1 once it is deployed: whether the HomeView offers its cooking mode on a recipe page, keeps the Cook page updating for ten minutes, and stays signed in; and its real screen size.
