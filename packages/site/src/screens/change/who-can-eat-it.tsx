import { AddLine } from '../../components/add-line.tsx';
import { Card } from '../../components/card.tsx';
import { Notice } from '../../components/notice.tsx';
import { SureButton } from '../../components/sure-button.tsx';
import { Caption, CardTitle, Label } from '../../components/text.tsx';
import type { ChangePage, DeclaredList, OpenRecipe } from '../../change/use-change-page.ts';

interface Wording {
  title: string;
  none: string;
  add: string;
  warning: (entry: string) => string;
}

const WORDING: Record<DeclaredList, Wording> = {
  contains: {
    title: 'It contains',
    none: 'Nothing is listed.',
    add: 'Something else it contains, such as nuts',
    warning: (entry) =>
      `Take ${entry} off only once you have checked every ingredient, and the packets.`,
  },
  diet: {
    title: 'It suits',
    none: 'No diet is listed.',
    add: 'A diet it suits, such as gluten-free. Check every ingredient first',
    warning: (entry) => `This recipe will no longer be listed as ${entry}.`,
  },
};

interface DeclaredCardProps {
  list: DeclaredList;
  entries: string[];
  page: Pick<ChangePage, 'declare' | 'saving'>;
}

function DeclaredCard({ list, entries, page: { declare, saving } }: DeclaredCardProps) {
  const { title, none, add, warning } = WORDING[list];
  return (
    <section aria-label={title}>
      <Label>{title}</Label>
      {entries.length === 0 && <p>{none}</p>}
      {entries.map((entry) => (
        <div key={entry}>
          <p>{entry}</p>
          <SureButton
            warning={warning(entry)}
            yes={`Take off ${entry}`}
            no="Keep it"
            disabled={saving}
            onSure={() =>
              void declare(
                list,
                entries.filter((one) => one !== entry),
              )
            }
          >
            {`Take off ${entry}`}
          </SureButton>
        </div>
      ))}
      <AddLine
        label={add}
        action="Add"
        disabled={saving}
        onAdd={(entry) => entries.includes(entry) || declare(list, [...entries, entry])}
      />
    </section>
  );
}

/** Allergens and diets. The assistant can add a warning here, and only a person can take one off. */
export function WhoCanEatIt({
  page,
  declared,
}: {
  page: ChangePage;
  declared: OpenRecipe['declared'];
}) {
  return (
    <Card>
      <CardTitle>Allergies and diets</CardTitle>
      <Caption>Only you can say a recipe is free of something. The assistant cannot.</Caption>
      <Notice>{page.problem}</Notice>
      <DeclaredCard list="contains" entries={declared.contains} page={page} />
      <DeclaredCard list="diet" entries={declared.diet} page={page} />
    </Card>
  );
}
