# Decisions: temperatures from the probes

| Id | Decision | Why | Status | Replaces |
|---|---|---|---|---|
| D490 | A temperature typed in is forecast from until the time it gives has passed, at home as well as away. | At home it lost its forecast after 2 minutes, as if a probe had gone quiet, so typing in was of little use when the house was not reporting. A probe the house stopped reporting on still loses its forecast. | Proposed by Claude | Nothing |
| D491 | Until the house has a nudge address, its automation asks once a minute whether a cook is running, and only while a probe is out of its charger. It sends nothing when no probe is reporting. | It needs one secret instead of two, and it starts within a minute. Sending empty lists would hide the boxes for typing temperatures in. | Proposed by Claude | The nudge and the empty heartbeat in `interfaces.md` section 4, for now |
