import { LinkButton } from '../../components/button.tsx';
import { Card } from '../../components/card.tsx';
import { Section, SideBySide } from '../../components/layout.tsx';
import { LoadedView } from '../../components/loaded-view.tsx';
import { Page } from '../../components/page.tsx';
import { ProposalsFrom } from '../../components/proposals-from.tsx';
import { LinkRow, Rows, type LinkRowProps } from '../../components/rows.tsx';
import { SectionTitle } from '../../components/text.tsx';
import type { DraftsPage } from '../../draft/use-drafts-page.ts';
import { ROUTES } from '../../routes.ts';

function DraftRows({ rows }: { rows: LinkRowProps[] }) {
  if (rows.length === 0) return <p>No drafts to check.</p>;
  return (
    <Card rows>
      <Rows>
        {rows.map((row) => (
          <LinkRow key={row.href} {...row} />
        ))}
      </Rows>
    </Card>
  );
}

export function Drafts({ page }: { page: DraftsPage }) {
  return (
    <Page title="Waiting for you" current="home" wide>
      <SideBySide
        first={
          <Section>
            <SectionTitle>Drafts to check</SectionTitle>
            <LoadedView state={page.loading.state}>
              {(rows) => <DraftRows rows={rows} />}
            </LoadedView>
            <LinkButton href={ROUTES.add}>Add a recipe</LinkButton>
          </Section>
        }
        second={
          <Section>
            <SectionTitle>Proposed changes</SectionTitle>
            <ProposalsFrom proposals={page.proposals} empty="No changes are waiting for you." />
          </Section>
        }
      />
    </Page>
  );
}
