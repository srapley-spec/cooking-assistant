import type { Categories, Filing } from '@cooking-assistant/core';
import { useState } from 'preact/hooks';
import { tagsText } from '../library/library-text.ts';
import type { RecipeCooked } from '../library/use-cooked.ts';
import type { RecipeFiling } from '../library/use-filing.ts';
import { useSaving } from '../loading/use-saving.ts';
import { useServices, useStore } from '../services.ts';
import { ROUTES, withQuery } from '../routes.ts';
import { Button, LinkButton } from './button.tsx';
import { Card } from './card.tsx';
import { CookedLine } from './cooked-line.tsx';
import { FilingChoices } from './filing-choices.tsx';
import './filing.css';
import { HeartsFor } from './hearts-for.tsx';
import { Notice } from './notice.tsx';

interface ChangeFilingProps {
  categories: Categories;
  now: Filing;
  save: (filing: Filing) => Promise<void>;
  close: () => void;
}

function ChangeFiling({ categories, now, save, close }: ChangeFilingProps) {
  const [filing, setFiling] = useState(now);
  const { saving, problem, run } = useSaving();
  const saveAndClose = async () => {
    if (await run(() => save(filing))) close();
  };
  return (
    <>
      <FilingChoices categories={categories} filing={filing} onChange={setFiling} />
      <Notice>{problem}</Notice>
      <Button kind="primary" disabled={saving} onPress={() => void saveAndClose()}>
        Save where it is filed
      </Button>
    </>
  );
}

function FiledUnder({ id, filing }: { id: string; filing: RecipeFiling }) {
  const [open, setOpen] = useState(false);
  const now = filing.of(id);
  return (
    <div class="filing">
      <div class="filing__line">
        <p role="status">{`Filed under: ${tagsText(now) || 'nothing yet'}`}</p>
        <Button
          label={open ? 'Close without filing' : 'Change where it is filed'}
          expanded={open}
          onPress={() => setOpen(!open)}
        >
          {open ? 'Close' : 'Change'}
        </Button>
      </div>
      {open && (
        <ChangeFiling
          categories={filing.categories}
          now={now}
          save={(wanted) => filing.save(id, wanted)}
          close={() => setOpen(false)}
        />
      )}
    </div>
  );
}

interface RecipeActionsProps {
  recipe: { id: string; name: string };
  /** Null until the catalogue is here. */
  filing: RecipeFiling | null;
  cooked: RecipeCooked | null;
}

/** What a household can do to a saved recipe from its card. Nothing, for anyone not signed in. */
export function RecipeActions({ recipe: { id, name }, filing, cooked }: RecipeActionsProps) {
  const token = useStore(useServices().session.token);
  if (token === null) return null;
  return (
    <Card key={id}>
      {cooked && <CookedLine id={id} cooked={cooked} />}
      <HeartsFor target={{ level: 'recipe', id }} name={name} />
      {filing && <FiledUnder id={id} filing={filing} />}
      <LinkButton href={withQuery(ROUTES.change, { recipe: id })}>Change this recipe</LinkButton>
    </Card>
  );
}
