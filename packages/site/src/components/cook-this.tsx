import type { Recipe } from '@cooking-assistant/core';
import { useState } from 'preact/hooks';
import type { Catalogue } from '../catalogue/catalogue.ts';
import { useCookThis, type CookThisPage } from '../cook/use-cook-this.ts';
import { ROUTES } from '../routes.ts';
import { useServices, useStore } from '../services.ts';
import { Button, LinkButton } from './button.tsx';
import { ButtonRow } from './button-row.tsx';
import { Card } from './card.tsx';
import { Choices } from './choices.tsx';
import { AskHowMuch } from './how-much.tsx';
import { Notice } from './notice.tsx';
import { Caption } from './text.tsx';
import { UndoStrip } from './undo-strip.tsx';

/** What was typed as the amount is no amount, so there is nothing to cook yet. */
const isUnclear = ({ howMuch }: CookThisPage): boolean => howMuch?.isUnclear ?? false;

function PutOnDay({ page }: { page: CookThisPage }) {
  const { done, undo, chooseHref } = page;
  return (
    <>
      <Choices
        label="Or put it on a day"
        options={page.days}
        selected={page.justPutOn}
        onSelect={page.putOn}
        disabled={page.saving || isUnclear(page)}
      />
      <UndoStrip undo={done && undo ? { text: done, back: undo } : null} disabled={page.saving} />
      {chooseHref && (
        <ButtonRow>
          <LinkButton href={chooseHref}>Choose who and when</LinkButton>
          <LinkButton href={ROUTES.week}>See the week</LinkButton>
        </ButtonRow>
      )}
    </>
  );
}

function When({ recipe, catalogue }: { recipe: Recipe; catalogue: Catalogue }) {
  const page = useCookThis(recipe, catalogue);
  return (
    <Card label={`When to cook ${recipe.name}`}>
      {page.howMuch && <AskHowMuch page={page.howMuch} />}
      <Button kind="primary" disabled={page.saving || isUnclear(page)} onPress={page.now}>
        Cook it now
      </Button>
      <Caption>
        Puts it on today and shows you the steps, timed from now. Nothing starts until you press
        Start the cook.
      </Caption>
      <PutOnDay page={page} />
      <Notice>{page.problem}</Notice>
    </Card>
  );
}

function Opening({ recipe, catalogue }: { recipe: Recipe; catalogue: Catalogue }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        kind={open ? 'secondary' : 'primary'}
        label={open ? 'Close: when to cook it' : undefined}
        expanded={open}
        onPress={() => setOpen(!open)}
      >
        {open ? 'Close' : 'Cook this'}
      </Button>
      {open && <When recipe={recipe} catalogue={catalogue} />}
    </>
  );
}

interface CookThisProps {
  id: string;
  /** Null until it is here. */
  catalogue: Catalogue | null;
}

/** The way from a recipe to cooking it. Only somebody signed in has a week to put it on. */
export function CookThis({ id, catalogue }: CookThisProps) {
  const token = useStore(useServices().session.token);
  const recipe = catalogue?.recipes[id];
  if (token === null || !catalogue || !recipe) return null;
  return <Opening key={id} recipe={recipe} catalogue={catalogue} />;
}
