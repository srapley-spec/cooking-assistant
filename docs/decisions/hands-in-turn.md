# Decisions: the people cooking are booked

| Id | Decision | Why | Status | Replaces |
|---|---|---|---|---|
| D856 | The timeline books the people cooking as it books equipment: no more steps done by hand are planned at once than there are cooks in the plan (default 2). The step placed later is moved earlier. A pinned step is never moved, and the `too-many-hands` warning stays for what pinned steps still leave | The simulated cooks found 12 minutes of knife work planned into 6 for one cook, who then fell behind a hot pan. A warning tells the cook the plan cannot be followed and leaves them to mend it | Proposed by Claude | The part of `docs/timeline.md` method step 8 that said "reported as a warning, not moved" |
| D857 | A running cook that is re-timed, and prep started early, do not book people yet | They use the same bookings without a number of cooks. Changing how a cook under way is moved needs its own tests | Proposed by Claude | Nothing |
