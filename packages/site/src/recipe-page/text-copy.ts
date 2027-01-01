/** The same recipe as plain text, for an assistant or anything else that reads from a link. */
import type { MethodStage } from '../components/method-list.tsx';
import type { Flag } from '../components/status-flag.tsx';
import { toEquipmentView } from '../recipe/equipment-view.ts';
import type { RecipeSection, RecipeViewModel } from '../recipe/recipe-view-model.ts';

const heading = (title: string): string => `\n${title.toUpperCase()}\n`;

const flagged = (flag: Flag | undefined): string => (flag ? ` [${flag.text.toLowerCase()}]` : '');

function methodLines({ name, when, steps }: MethodStage): string[] {
  const title = [name, when && `(${when})`].filter(Boolean).join(' ');
  return [
    ...(title ? [title] : []),
    ...steps.flatMap(({ text, detail, facts, flag }, index) => [
      `${index + 1}. ${text}${facts.length > 0 ? ` (${facts.join('; ')})` : ''}${flagged(flag)}`,
      ...detail.map((line) => `   - ${line}`),
    ]),
  ];
}

function sectionLines({ groups, stages }: RecipeSection): string[] {
  const ingredients = groups.flatMap(({ name, rows }) => [
    ...(name ? [`${name}:`] : []),
    ...rows.map(({ line, note, flag }) => `- ${line}${note ? ` (${note})` : ''}${flagged(flag)}`),
  ]);
  return [
    ...(ingredients.length > 0 ? [heading('Ingredients'), ...ingredients] : []),
    ...(stages.length > 0 ? [heading('Method'), ...stages.flatMap(methodLines)] : []),
  ];
}

const listed = (title: string, lines: string[]): string[] =>
  lines.length === 0 ? [] : [heading(title), ...lines.map((line) => `- ${line}`)];

export function toText(view: RecipeViewModel): string {
  const lines = [
    view.name,
    view.summary,
    view.facts.join('. '),
    ...view.allergens.map(({ flag, detail }) => `${flag.text}. ${detail}`),
    ...view.allergens.flatMap(({ way }) => (way ? [`${way.flag.text}: see the end.`] : [])),
    view.contains,
    ...listed('Equipment you need', toEquipmentView(view.equipment, null).listed),
    ...listed(
      'Choices',
      view.choices.map(({ label, options }) => {
        const names = options.map((o) => (o.detail ? `${o.label} (${o.detail})` : o.label));
        return `${label}: ${names.join(' or ')}`;
      }),
    ),
    ...view.parts.flatMap((part) => [heading(part.name), part.note, ...sectionLines(part)]),
    ...sectionLines(view),
    ...view.allergens.flatMap(({ way }) =>
      way ? listed(way.title, [...way.lines, way.warning]) : [],
    ),
    ...listed('Not recorded yet', view.gaps),
    heading('Where it came from'),
    [view.source.text, view.source.url].filter(Boolean).join('\n'),
  ];
  return `${lines.filter(Boolean).join('\n')}\n`;
}
