# Decisions: alerts without a voice

| Id | Decision | Why | Status | Replaces |
|---|---|---|---|---|
| D580 | Alerts are not read out unless somebody turns that on. | "The app keeps talking me through what I should be doing, doesn't really make sense. I need to turn this off or at least have the ability to turn this off as configuration in the app" (31 Dec 2026). Talking is for an assistant. | Sam asked for the switch; that it starts off is Claude's reading | Speaking every alert (spec 4.7, D86) |
| D581 | With the voice off every alert still comes, at the same time and with the same words on the screen, and makes a short sound that the app plays itself. | A timer or a probe must not be missed. A notification's own sound is silent when the phone is on silent; the voice was not. If a pushed alert finds the phone not on silent, its notification sounds as well. | Proposed by Claude | Nothing |
| D582 | Each device has its own switch, and the app keeps it, not the Worker. | One person can want the voice and another not. The app announces things while no web code runs, so it has to know. It cost a new build of the app. | Proposed by Claude | Nothing |
| D583 | The kitchen speaker keeps its own switch, for each cook. | It is a different thing to want. When it is joined up, a home where no phone speaks would hear every alert from it after 10 seconds, so whether it starts on has to be decided then. | Proposed by Claude | Nothing |
