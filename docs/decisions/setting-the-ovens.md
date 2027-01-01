# Decisions: setting the ovens from the app

| Id | Decision | Why | Status | Replaces |
|---|---|---|---|---|
| D720 | The app can send a mode and a temperature to either oven. Every other appliance stays out of its reach. | Sam, 1 Jan 2027: "Can we get the app to send the temperature and control settings to each oven?" | Sam | D27's "The app never controls an oven" |
| D721 | An oven is set only by a person pressing a button that names the oven, the mode and the temperature. Nothing is sent when a step begins. | It heats a real oven, perhaps with something in it or nobody in the room. | Proposed by Claude | Nothing |
| D722 | The house comes for orders. The Worker never calls it with one. | Nothing outside the house can call in and no house token leaves it, as before. It costs a few seconds. | Proposed by Claude | Nothing |
| D723 | The voice assistant has no tool for this. | A misheard sentence could heat an oven. | Proposed by Claude | Nothing |
| D724 | An order is handed out once and lapses after 60 seconds. | An oven must not come on late, or twice, because a connection came back. | Proposed by Claude | Nothing |
| D725 | With no word from the oven, the screen says to go and check it. | It may have started. | Proposed by Claude | Nothing |
| D726 | A stop goes first, and is let through when the oven only refuses to be started from afar. | Stopping heat is the safe direction. | Proposed by Claude | Nothing |
