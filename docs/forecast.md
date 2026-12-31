# How a probe's finish time is forecast

**Proposed** (Claude, 28 Dec 2026). Built as `forecast` in `packages/core/src/probes/`. Tested by replaying the four cooking curves recorded at Christmas 2026 (`tests/fixtures/core/probe-curves.json`).

## Method

A straight line through the last 30 minutes of readings, carried on from the latest reading to the target. No forecast is given until the probe has made 40% of its climb from the first reading to the target. From 80% it is marked high confidence. Nothing is given while it is climbing slower than 0.05°C a minute, over the 30 minutes or over the last 10. That is a stall or a flicker of the probe, and a line through it would finish hours or weeks away.

## Why

At each recorded reading, each method forecast the finish from only the readings so far. The figures are minutes out: plus is too late, minus too early.

| Curve | Share of climb | Time left | Straight line, 30 min | Curve towards the oven's temperature, 30 min | Model of a solid sphere |
|---|---|---|---|---|---|
| Joint, further cooked | 23% | 68 | +42 | +72 | -27 |
| Joint, further cooked | 40% | 52 | +6 | +20 | -17 |
| Joint, further cooked | 76% | 22 | -2 | +2 | -6 |
| Joint, rare | 24% | 57 | +51 | +70 | -25 |
| Joint, rare | 41% | 41 | +13 | +22 | -14 |
| Joint, rare | 84% | 11 | +1 | +2 | -2 |
| Bird, thigh | 29% | 59 | +40 | +73 | -27 |
| Bird, thigh | 51% | 46 | -17 | -10 | -23 |
| Bird, thigh | 76% | 27 | -9 | -5 | -14 |
| Bird, breast | 53% | 53 | -15 | -8 | -33 |
| Bird, breast | 98% | 3 | -1 | 0 | -2 |

- Every method is badly wrong early, because the centre stays cold and then speeds up. So nothing is shown early.
- After 40%, the straight line was within 17 minutes, and within 2 minutes after 80%, at the recorded readings. See "Limits" for frequent ones.
- The curve towards the oven's temperature did better for the bird and worse for the joints. It also needs the oven's temperature, which is not known away from home. Neither was clearly better, so the simpler one is used.

## In a live cook

The server gives it one reading a minute, the last of each. A probe the house reports on that has been quiet for `staleProbeAfterSeconds` has no forecast. A temperature somebody typed in, at home or away, is forecast from until the time it gives has passed (D490). How a forecast moves the meal is in `docs/timeline.md`, "While cooking".

## Limits

- Four curves from one day, written down by hand 7 to 41 minutes apart. One real probe's curve, for a crown and with a reading a minute, is in the same file under `frequent`.
- Expect frequent readings to do worse than the table. The reviewer filled in the curves to one reading every 10 seconds, with straight lines between the recorded points. High confidence was then up to 7 minutes too early for the bird and within 1 for the joints, and low confidence was out by up to 18. The points between are made up, so this is an indication only.
- Meat that climbs slower than 3°C an hour gets no forecast.
- On that curve a forecast first came 31 minutes before the end. It was 5.5 minutes late at first, then up to 5.6 early, and within 3.5 for the last ten minutes.
- It tends to be too early for a bird, whose climb slows near the end.
- A change of oven temperature is noticed only as the readings change.
- It forecasts the climb to target only. The rise after taking food out (10.8°C for the rare joint) is plotted, not forecast.

Compare the methods again when there are curves recorded by the app.
