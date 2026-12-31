# Decisions: steps kept together as jobs

| Id | Decision | Why | Status | Replaces |
|---|---|---|---|---|
| D560 | Steps are listed job by job, not strictly by the clock. A job is a run of things done by hand that follow straight on, up to the timer they set going. | Sam, 31 Dec 2026: the list had preparing the rice, then the curry paste, then cooking the rice. "That's just not a sensible way of grouping the activities." Two jobs that overlap by a few minutes are now listed one after the other, so a time can be a little earlier than the one above it. | Asked for by Sam; how a job is worked out is Claude's proposal | The order of rows in "Output" (`docs/timeline.md` step 10), on the screens |
| D561 | Grouping only changes the order of the list. It moves no step in time. | Times carry the food safety checks and the ovens. Moving them is a different change with its own risks. | Proposed by Claude | Nothing |
| D562 | Each job has a heading: its dish, or its part of the dish, such as "Rice". A part is an ingredient group with a timer of its own. A meal about one thing has no headings. | A heading says why a time goes back, and what the next few steps are for. Groups such as "For the tin" are only got ready, so they are not headings. | Proposed by Claude | Nothing |
| D563 | A wait of more than five minutes after something done by hand ends the job. | That is long enough to do something else. The number is in `packages/core/src/timeline/jobs.ts`. | Proposed by Claude | Nothing |
| D564 | Aloud, of the things that fall at the same moment, what goes straight on from a job already begun is said first. | They were said by the alphabet. An alert keeps its id, so none is said twice. | Proposed by Claude | Nothing |
