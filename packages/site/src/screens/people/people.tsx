import { AddForm } from '../../components/add-form.tsx';
import { AssistantCard } from '../../components/assistant-card.tsx';
import { Card } from '../../components/card.tsx';
import { ListOrDetail } from '../../components/list-or-detail.tsx';
import { LoadedView } from '../../components/loaded-view.tsx';
import { Notice } from '../../components/notice.tsx';
import { OpenRows } from '../../components/open-rows.tsx';
import { Page } from '../../components/page.tsx';
import { ProposalsFrom } from '../../components/proposals-from.tsx';
import { Caption } from '../../components/text.tsx';
import type { PeoplePage, ReadyPeople } from '../../household/use-people-page.ts';
import { ROUTES } from '../../routes.ts';
import { Who } from './who.tsx';

interface ReadyProps {
  ready: ReadyPeople;
  page: PeoplePage;
}

function Lists({ ready, page }: ReadyProps) {
  const { people, groups, who } = ready;
  return (
    <>
      <OpenRows
        title="People"
        rows={people}
        empty="Nobody yet. Add who you cook for."
        current={who?.id}
        onOpen={page.open}
      />
      <AddForm
        label="Someone else"
        button="Add a person"
        disabled={page.saving}
        onAdd={(name) => page.add('person', name)}
      />
      <OpenRows
        title="Groups"
        rows={groups}
        empty="No groups yet. A group is people who eat together often."
        current={who?.id}
        onOpen={page.open}
      />
      <AddForm
        label="Another group"
        button="Add a group"
        disabled={page.saving}
        onAdd={(name) => page.add('group', name)}
      />
    </>
  );
}

function Assistant({ page }: { page: PeoplePage }) {
  return (
    <>
      <AssistantCard
        title="Say how someone likes things"
        placeholder="They like their vegetables soft"
        has="It can see who is listed here. Nothing is saved until you accept it."
        {...page.assistant}
      />
      <ProposalsFrom proposals={page.proposals} empty="Nothing waiting to be accepted." />
    </>
  );
}

function Ready({ ready, page }: ReadyProps) {
  const { who } = ready;
  return (
    <ListOrDetail
      back={{ href: ROUTES.people, label: 'Everyone' }}
      prompt="Pick someone to see what they like and what they cannot have."
      list={
        <>
          <Lists ready={ready} page={page} />
          <Assistant page={page} />
        </>
      }
      detail={who && <Who key={who.id} who={who} page={page} />}
    />
  );
}

/** The people cooked for: how they like things, and what they cannot have. */
export function PeopleScreen({ page }: { page: PeoplePage }) {
  return (
    <Page title="People" current="people" wide>
      <Card tone="sunken">
        <Caption>
          Private. This is kept with your household and never published with the recipes.
        </Caption>
      </Card>
      <Notice>{page.problem}</Notice>
      <a class="text-link" href={ROUTES.devices}>
        Face ID and signed-in devices
      </a>
      <LoadedView state={page.state}>{(ready) => <Ready ready={ready} page={page} />}</LoadedView>
    </Page>
  );
}
