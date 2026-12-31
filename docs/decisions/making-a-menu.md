# Decisions: making a menu

| Id | Decision | Why | Status | Replaces |
|---|---|---|---|---|
| D510 | A new menu starts with Starter, Main and Puddings (`packages/site/src/config/menu-editor.json`). A new course left empty is not saved. One that was saved empty stays until somebody removes it. | They are the courses Sam named. An empty course in a saved menu says there was one and that its dishes are not known. | Proposed by Claude | Nothing |
| D511 | A course named after a type of meal starts with the recipes filed under it. | Filing puddings then pays off where they are chosen. | Proposed by Claude | Nothing |
| D512 | Changes are kept on the device until they are saved or undone, and forgotten at sign-out. | Looking at a recipe on the way must lose nothing. They are compared with what is stored, never with the copy the site was built with, so the screen needs the network to open. | Proposed by Claude | Nothing |
| D513 | Before a menu is sent, the screen compares the stored one with the one it began from, and refuses if they differ. | A whole menu is sent, so an old copy would undo a newer change. Cost: two saves in the same second or so can still cross, because the Worker does not check. | Proposed by Claude | Nothing |
