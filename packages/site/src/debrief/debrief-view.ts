import type {
  Debrief,
  Feedback,
  FoodPhoto,
  Library,
  Target,
  Verdict,
} from '@cooking-assistant/core';
import type { FlagTone } from '../components/status-flag.tsx';
import { formatDay } from '../format/time.ts';
import { readable } from '../format/words.ts';

export interface SaidView {
  id: string;
  tone: FlagTone;
  verdict: string;
  about: string;
  text: string;
  by: string;
}

export interface GapView {
  text: string;
  about: string | null;
}

export interface Subject {
  target: Target;
  name: string;
}

export interface DebriefView {
  title: string;
  day: string;
  /** What a heart, a line and a photo can be about: the whole meal first. */
  subjects: Subject[];
  said: SaidView[];
  photos: (FoodPhoto & { of: string })[];
  gaps: GapView[];
}

const VERDICTS: Record<Verdict, { tone: FlagTone; text: string }> = {
  keep: { tone: 'done', text: 'Keep' },
  change: { tone: 'planned', text: 'Change' },
  note: { tone: 'neutral', text: 'Note' },
};

/** The recipe a step belongs to is the part of its id before the last slash. */
const recipeOf = (stepId: string): string => stepId.split('/').at(-2) ?? stepId;

export function nameOf({ level, id }: Target, { recipes, menus }: Library): string {
  if (level === 'menu') return menus[id]?.name ?? readable(id);
  if (level === 'course') return readable(id);
  const recipe = level === 'step' ? recipeOf(id) : id;
  return recipes[recipe]?.name ?? readable(recipe);
}

const toSaid = ({ id, verdict, target, text, by }: Feedback, library: Library): SaidView => ({
  id,
  tone: VERDICTS[verdict].tone,
  verdict: VERDICTS[verdict].text,
  about: nameOf(target, library),
  text,
  by: readable(by),
});

/** The whole menu, then each dish that was cooked. */
function subjectsOf({ cook: { menu: id, dishes } }: Debrief, library: Library): Subject[] {
  const menu = id === undefined ? undefined : library.menus[id];
  const cooked = dishes ?? menu?.courses.flatMap((course) => course.dishes) ?? [];
  const targets: Target[] = [...new Set(cooked)].map((dish) => ({ level: 'recipe', id: dish }));
  if (id !== undefined) targets.unshift({ level: 'menu', id });
  return targets.map((target) => ({
    target,
    name: target.level === 'menu' ? 'The whole meal' : nameOf(target, library),
  }));
}

export function toDebriefView(debrief: Debrief, library: Library): DebriefView {
  const { cook, feedback, photos, gaps } = debrief;
  return {
    title: cook.name,
    day: formatDay(cook.date),
    subjects: subjectsOf(debrief, library),
    said: feedback.map((one) => toSaid(one, library)),
    photos: photos.map((photo) => ({
      ...photo,
      of: photo.caption ?? nameOf(photo.target, library),
    })),
    gaps: gaps.map(({ about, text }) => ({
      text,
      about: about ? nameOf({ level: 'step', id: about }, library) : null,
    })),
  };
}
