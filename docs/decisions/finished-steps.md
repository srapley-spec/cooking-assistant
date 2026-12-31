# Decisions: finished steps in a cook

| Id | Decision | Why | Status | Replaces |
|---|---|---|---|---|
| D550 | In the live cook, a finished step stays in the list, in its place, smaller and marked "Done" or "Skipped". A switch above the list, "Keep finished steps in the list", folds them away as before. | Sam, 31 Dec 2026: steps that went into a submenu when done were confusing, and other people may prefer that, so both are there. It makes the list longer: on a phone, what is next moves down as steps are finished. | Sam | Finished steps always folded away |
| D551 | The switch starts on, and each device remembers it. It is not kept for each person. | Sam described the new way first and the old one as the alternative. A kitchen iPad is shared, and the choice between list and cards is already kept the same way. | Proposed by Claude | Nothing |
| D552 | A finished step keeps exactly the time, place and words its row had just before it was marked, however early or late it is marked. The Worker keeps that time with the mark, and a device with no signal works it out itself. | Marking a step moves its start or end to when it really happened, so listing by those moved a timer that was confirmed late down the list. | Proposed by Claude | Nothing |
| D553 | A finished row is at least 44 px high, not the 64 px of cook mode. | Smaller is what was asked for. Opening one is rare, and the buttons inside are still 64 px. | Proposed by Claude | Nothing |
| D554 | On an iPad the list is not scrolled to the current step by itself, although finished steps can fill it. | The same column starts with the warnings about food safety, which scrolling would hide. The step to do now is always shown large beside the list. | Proposed by Claude | Nothing |
