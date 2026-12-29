import { LinkButton } from '../../components/button.tsx';
import { LinkRow, Rows } from '../../components/rows.tsx';
import { StatusFlag } from '../../components/status-flag.tsx';
import { Caption, Label, SectionTitle } from '../../components/text.tsx';
import { Card } from '../../components/card.tsx';
import type { FrozenDetails as Details } from '../../freezer/freezer-view.ts';
import type { FreezerPage } from '../../freezer/use-freezer-page.ts';
import { FrozenActions } from './frozen-actions.tsx';

const TO_USE = 'To use it: defrost it in the fridge, and eat it within 24 hours of it thawing.';

interface DetailsProps {
  open: Details;
  page: FreezerPage;
}

function KeptFor({ keptFor }: Pick<Details, 'keptFor'>) {
  if (keptFor.length === 0) return null;
  return (
    <>
      <Label>Kept for</Label>
      <Rows>
        {keptFor.map((row) => (
          <LinkRow key={row.title} {...row} />
        ))}
      </Rows>
      <Caption>Using it for something else could leave a meal short.</Caption>
    </>
  );
}

function CookWithThis({ recipes, cooking, ideas }: Details) {
  return (
    <>
      <Label>Cook with this</Label>
      {cooking ? <p>{cooking}</p> : <Caption>From your recipes</Caption>}
      {!cooking && (
        <Rows>
          {recipes.map((row) => (
            <LinkRow key={row.href} {...row} />
          ))}
        </Rows>
      )}
      {ideas && <LinkButton href={ideas}>Get ideas</LinkButton>}
      <Caption>{TO_USE}</Caption>
    </>
  );
}

/** Under its own row, on a phone. */
export function InPlace({ open, page }: DetailsProps) {
  return (
    <>
      <p>{open.why}</p>
      <KeptFor {...open} />
      <FrozenActions open={open} page={page} />
      <CookWithThis {...open} />
    </>
  );
}

/** Beside the list, on an iPad. */
export function Beside({ open, page }: DetailsProps) {
  return (
    <>
      <SectionTitle>{open.name}</SectionTitle>
      <Caption>{`${open.amount} · ${open.detail}`}</Caption>
      <div class="tag-row">
        {open.flags.map((flag) => (
          <StatusFlag key={flag.text} {...flag} />
        ))}
      </div>
      <Card label="Use it">
        <p>{open.why}</p>
        <KeptFor {...open} />
        <FrozenActions open={open} page={page} />
      </Card>
      <Card label="Cook with this">
        <CookWithThis {...open} />
      </Card>
    </>
  );
}
