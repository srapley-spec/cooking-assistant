import type { Plan } from '@cooking-assistant/core';
import { addDeviceMinutes, dateOf } from '../format/time.ts';

/** The same meal, later or earlier. Rows with a time of their own move with it. */
export function movePlan(plan: Plan, minutes: number): Plan {
  const courses = plan.courses.map((course) => ({
    ...course,
    serveAt: addDeviceMinutes(course.serveAt, minutes),
  }));
  return {
    ...plan,
    date: dateOf(courses[0]?.serveAt ?? plan.date),
    courses,
    ...(plan.extraRows && {
      extraRows: plan.extraRows.map((row) =>
        row.at === undefined ? row : { ...row, at: addDeviceMinutes(row.at, minutes) },
      ),
    }),
  };
}
