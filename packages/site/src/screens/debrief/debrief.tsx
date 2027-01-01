import { AssistantCard } from '../../components/assistant-card.tsx';
import { Button, LinkButton } from '../../components/button.tsx';
import { HandOffCard } from '../../components/hand-off-card.tsx';
import { Section, SideBySide } from '../../components/layout.tsx';
import { LoadedView } from '../../components/loaded-view.tsx';
import { Notice } from '../../components/notice.tsx';
import { Page } from '../../components/page.tsx';
import { ProposalsFrom } from '../../components/proposals-from.tsx';
import { SaidCard } from '../../components/said-card.tsx';
import { StatusFlag } from '../../components/status-flag.tsx';
import { Caption, SectionTitle } from '../../components/text.tsx';
import type { DebriefKnown, DebriefPage } from '../../debrief/use-debrief-page.ts';
import { useQuickThings } from '../../debrief/use-quick-things.ts';
import { ROUTES } from '../../routes.ts';
import { FirstTime } from './first-time.tsx';
import { Gaps } from './gaps.tsx';
import { Publish } from './publish.tsx';
import { QuickThings } from './quick-things.tsx';

const NONE_YET =
  'Nothing has come back yet. If you talked it over by voice, ask your assistant to save it.';

function TalkItOver({ page }: { page: DebriefPage }) {
  return (
    <Section>
      <SectionTitle>Talk it over</SectionTitle>
      <AssistantCard
        {...page.conversation}
        title="Tell it how the meal went"
        placeholder="Say what worked and what you would change."
        has="It already has the recipes and the record of this cook."
      />
      <HandOffCard
        {...page.handOff}
        title="Or talk to your assistant, by voice"
        has="the recipes and the record of this cook."
        comesBackTo="this screen, with what it saved to accept or reject."
      />
    </Section>
  );
}

function Said({ said }: Pick<DebriefKnown['view'], 'said'>) {
  return (
    <Section>
      <SectionTitle>What you said</SectionTitle>
      {said.length === 0 && <p>Nothing saved yet.</p>}
      {said.map((one) => (
        <SaidCard key={one.id} {...one} />
      ))}
    </Section>
  );
}

function Everything({ known, page }: { known: DebriefKnown; page: DebriefPage }) {
  const { cook, view, owner, people } = known;
  const { refresh, saves } = page;
  const quick = useQuickThings({
    cook: cook.id,
    subjects: view.subjects,
    owner,
    people,
    reload: refresh,
  });
  return (
    <SideBySide
      first={
        <>
          {cook.finished && <FirstTime dishes={cook.dishes} />}
          <QuickThings quick={quick} photos={view.photos} />
          <TalkItOver page={page} />
        </>
      }
      second={
        <>
          <Section>
            <SectionTitle>From your conversation</SectionTitle>
            <ProposalsFrom proposals={page.proposals} empty={NONE_YET} />
            <Caption>
              An accepted change is saved to the recipe with its reason, so next time shows why.
            </Caption>
          </Section>
          <Said said={view.said} />
          <Gaps cook={cook.id} gaps={view.gaps} by={quick.by} reload={refresh} />
          <Publish known={known} saves={saves} onPublished={refresh} />
          {known.publishing === 'ready' && (
            <>
              <Notice>{page.removeProblem}</Notice>
              <Button onPress={page.remove} disabled={page.removing}>
                Delete this cook
              </Button>
            </>
          )}
        </>
      }
    />
  );
}

const ADD_LATER =
  'Add anything you want to remember, now or whenever you like. None of it is needed.';
const NOT_ENDED = 'The quick things are here. The real debrief is a conversation.';

/** A cook that has ended is already kept, so the first thing offered is to leave. */
function Saved({ known: { cook, view } }: { known: DebriefKnown }) {
  return (
    <>
      {cook.finished && (
        <div>
          <StatusFlag tone="done" text="Saved" />
        </div>
      )}
      <p>{`${view.title}, ${view.day}. ${cook.finished ? ADD_LATER : NOT_ENDED}`}</p>
      {cook.finished && (
        <LinkButton kind="primary" href={ROUTES.home}>
          Done
        </LinkButton>
      )}
    </>
  );
}

export function DebriefScreen({ page }: { page: DebriefPage }) {
  return (
    <Page title="After the meal" current="home" wide meal={page.meal}>
      <Notice>{page.debrief.problem}</Notice>
      <LoadedView state={page.debrief.state}>
        {(known) => (
          <>
            <Saved known={known} />
            <Everything known={known} page={page} />
          </>
        )}
      </LoadedView>
    </Page>
  );
}
