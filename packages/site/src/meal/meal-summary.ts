import type { Plan } from '@cooking-assistant/core';
import { formatClock } from '../format/time.ts';
import { count, inWords } from '../format/words.ts';

const WHERE: Record<Plan['kitchen'], string> = {
  home: 'cooking at home',
  away: 'cooking somewhere else',
};

/** "11 dishes · 9 people · eat at 15:50 · cooking at home", with a time for each course. */
export function mealSummary({ courses, headCount, kitchen }: Plan): string {
  const dishes = courses.reduce((sum, course) => sum + course.dishes.length, 0);
  const times = [...new Set(courses.map(({ serveAt }) => formatClock(serveAt)))];
  return [
    count(dishes, 'dish', 'dishes'),
    count(headCount, 'person', 'people'),
    `eat at ${inWords(times)}`,
    WHERE[kitchen],
  ].join(' · ');
}
