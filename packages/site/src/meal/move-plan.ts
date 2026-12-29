import type { Plan } from '@cooking-assistant/core';
import {
  addDays,
  addDeviceMinutes,
  dateOf,
  daysBetween,
  timeOf,
  zonedTime,
} from '../format/time.ts';

type Move = (at: string) => string;

/** Rows with a time of their own move with the meal. */
function moved(plan: Plan, to: Move): Plan {
  const courses = plan.courses.map((course) => ({
    ...course,
    serveAt: to(course.serveAt),
  }));
  return {
    ...plan,
    date: dateOf(courses[0]?.serveAt ?? plan.date),
    courses,
    ...(plan.extraRows && {
      extraRows: plan.extraRows.map((row) =>
        row.at === undefined ? row : { ...row, at: to(row.at) },
      ),
    }),
  };
}

/** The same meal, later or earlier. */
export const movePlan = (plan: Plan, minutes: number): Plan =>
  moved(plan, (at) => addDeviceMinutes(at, minutes));

/** The same meal at the same time of day, on another day. */
export function movePlanTo(plan: Plan, date: string): Plan {
  const days = daysBetween(plan.date, date);
  return { ...moved(plan, (at) => zonedTime(addDays(dateOf(at), days), timeOf(at))), date };
}
