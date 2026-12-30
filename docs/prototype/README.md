# Prototype screens

> The look changed on 30 Dec 2026 to "Recipe tin" (D480). These files still show the first look: their layouts and wording stand, their colours and type do not. `../design-system/` is current.

Source of the clickable prototype as of 29 Dec 2026.

These files are a design record, not app code. They run only inside the design canvas they were made in, and none of this code carries over to the build.

- `*.dc.html`: one file per screen. Phone screens, plus `Pad.dc.html` (the iPad kitchen display), `PadHome.dc.html` (iPad home and recipes) and `HomeView.dc.html`.
- `Week.dc.html`, `Buy.dc.html`, iPad `PadWeek.dc.html`: added 29 Dec 2026. Meals on days, and one shopping list for all of them. The meals in them are invented.
- `NewRecipe.dc.html`: added 29 Dec 2026. Talking over what to cook. The people and meals in it are invented.
- `Freezer.dc.html`, `FreezerAdd.dc.html`, iPad `PadFreezer.dc.html`: added 29 Dec 2026. What is in the freezer, the first inventory, and using it up. The food in them is invented.
- `MealNav.dc.html`, `TabBar.dc.html`: the two parts every screen shares, added 29 Dec 2026: where you are in a meal, and the bar on every phone screen.
- `canvas.json`: screen titles and layout.

Left out on purpose: the Kitchen screen (the equipment list stays out of this repo) and the People screen (preferences and needs are kept private). Links to those two screens go nowhere here.
