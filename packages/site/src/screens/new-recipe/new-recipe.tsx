import { MAX_MESSAGES, type MealIdea } from '@cooking-assistant/core';
import { Button, SubmitButton } from '../../components/button.tsx';
import { Card } from '../../components/card.tsx';
import { ManyChoices } from '../../components/choices.tsx';
import { Form } from '../../components/form.tsx';
import { IdeaCard } from '../../components/idea-card.tsx';
import { NewSizeCard } from '../../components/new-size.tsx';
import { Notice } from '../../components/notice.tsx';
import { Page } from '../../components/page.tsx';
import { Asked, AtTop, Earlier, NewestTurn, Talk, Ways } from '../../components/talk.tsx';
import { TextArea } from '../../components/text-area.tsx';
import { Caption, CardTitle, Label } from '../../components/text.tsx';
import { count } from '../../format/words.ts';
import type { Turn } from '../../new-recipe/kept-talk.ts';
import { talkView, type TalkView } from '../../new-recipe/talk-view.ts';
import type { NewRecipePage } from '../../new-recipe/use-new-recipe-page.ts';
import { ROUTES } from '../../routes.ts';

interface PageProps {
  page: NewRecipePage;
}

function WhoIsEating({ page: { people, eating, pick, counts } }: PageProps) {
  if (people.length === 0) return null;
  return (
    <>
      <ManyChoices label="Who is eating?" options={people} selected={eating} onToggle={pick} />
      <Caption>
        {counts} <a href={ROUTES.people}>People</a>
      </Caption>
    </>
  );
}

function Start({ page }: PageProps) {
  return (
    <>
      <p>
        Say what you’d like to eat, or what you have in. You get a few ideas, and you can answer
        back until one sounds right.
      </p>
      <Card tone="sunken">
        <Label>For example</Label>
        <p>Leeks, bacon and half a tub of cream to use up.</p>
        <p>A chicken traybake for four, in under an hour.</p>
        <Caption>Know exactly what you want? Choose Write the recipe and skip the ideas.</Caption>
      </Card>
      <WhoIsEating page={page} />
    </>
  );
}

function Ideas({ page, ideas, quiet = false }: PageProps & { ideas: MealIdea[]; quiet?: boolean }) {
  return (
    <>
      {ideas.map((idea) => (
        <IdeaCard
          key={idea.name}
          idea={idea}
          allergens={page.allergensIn(idea)}
          onWrite={() => page.write(idea)}
          disabled={page.isBusy}
          quiet={quiet}
        />
      ))}
    </>
  );
}

function EarlierTurn({ page, turn }: PageProps & { turn: Turn }) {
  const names = turn.ideas.map(({ name }) => name);
  return (
    <>
      <Asked>{turn.asked}</Asked>
      {names.length === 0 ? (
        <p>{turn.answer}</p>
      ) : (
        <Earlier line={`Earlier ideas: ${names.join(', ')}`}>
          <p>{turn.answer}</p>
          <Ideas page={page} ideas={turn.ideas} quiet />
        </Earlier>
      )}
    </>
  );
}

const CAN_LEAVE =
  'This can take a couple of minutes. You do not have to wait here: the recipe will be in Waiting for you on Home. If you stay, it opens for you to look over. Nothing is saved until you save it.';
/** Until the Worker has the request, leaving the page could lose it. */
const SENDING = 'Asking for it. Stay on this screen for a moment.';

function Writing({ name, canLeave }: { name: string; canLeave: boolean }) {
  return (
    <Card tone="now">
      <Label tone="ember">Writing the recipe</Label>
      <CardTitle>{name}</CardTitle>
      <p>{canLeave ? CAN_LEAVE : SENDING}</p>
    </Card>
  );
}

const Reply = ({ turn }: { turn: Turn }) => (
  <>
    <p>{turn.answer}</p>
    {turn.example && (
      <Caption>This is an example reply. No assistant is connected to the app yet.</Caption>
    )}
  </>
);

const Waiting = ({ view: { thinking, writing, canLeave } }: { view: TalkView }) => (
  <>
    {thinking && <p>Thinking of ideas… This can take a minute.</p>}
    {writing !== null && <Writing name={writing} canLeave={canLeave} />}
  </>
);

const Newest = ({ view }: { view: TalkView }) => (
  <NewestTurn shows={view.writing ?? view.reply}>
    {view.reply && <Reply turn={view.reply} />}
    <Waiting view={view} />
  </NewestTurn>
);

const Top = ({ page, whom }: PageProps & { whom: string | null }) => (
  <Ways>
    <Caption>{[whom, page.counts].filter(Boolean).join(' ')}</Caption>
    <Button onPress={page.startAgain} disabled={page.isBusy}>
      Start again
    </Button>
  </Ways>
);

function Said({ page, view }: PageProps & { view: TalkView }) {
  return (
    <>
      {view.isNew ? <Start page={page} /> : <Top page={page} whom={view.whom} />}
      {view.earlier.map((turn, index) => (
        <EarlierTurn key={index} page={page} turn={turn} />
      ))}
      {view.asked && <Asked>{view.asked}</Asked>}
      <Newest view={view} />
      <HowMuch page={page} />
    </>
  );
}

function FirstBox({ page: { text, setText, suggest, write, isBusy } }: PageProps) {
  const disabled = isBusy || text.trim() === '';
  return (
    <Form onSubmit={suggest}>
      <TextArea
        label="Type it, or use the microphone on your keyboard"
        value={text}
        onInput={setText}
        placeholder="What you fancy, or what you have in"
        rows={2}
      />
      <Ways>
        <SubmitButton kind="primary" disabled={disabled}>
          Suggest ideas
        </SubmitButton>
        <Button onPress={() => write()} disabled={disabled}>
          Write the recipe
        </Button>
      </Ways>
    </Form>
  );
}

function AnswerBox({ page: { text, setText, suggest, isBusy, left } }: PageProps) {
  if (left <= 0) {
    return (
      <p>
        {`That is all ${MAX_MESSAGES} messages. Choose an idea to have it written, or start again.`}
      </p>
    );
  }
  return (
    <Form onSubmit={suggest} inline>
      <TextArea
        label={`None right? Answer back. ${count(left, 'message')} left.`}
        value={text}
        onInput={setText}
        placeholder="No oven, something lighter…"
        rows={1}
      />
      <SubmitButton disabled={isBusy || text.trim() === ''}>Send</SubmitButton>
    </Form>
  );
}

/** How much to make, once something is to be written. It takes the place of the ideas and the box. */
const HowMuch = ({ page: { howMuch } }: PageProps) =>
  howMuch && (
    <AtTop>
      <NewSizeCard question={howMuch} />
    </AtTop>
  );

const Box = ({ page, view }: PageProps & { view: TalkView }) => (
  <>
    <Notice>{page.warnings.join(' ')}</Notice>
    <Notice>{view.problem}</Notice>
    {page.talk.turns.length === 0 ? <FirstBox page={page} /> : <AnswerBox page={page} />}
  </>
);

/** Talks over what to cook, then has a recipe written. It makes a draft, and never saves one. */
export function NewRecipe({ page }: PageProps) {
  const view = talkView(page.talk, page.doing, page);
  const isAsking = page.howMuch !== null;
  return (
    <Page title="What do you fancy?" current="newRecipe" wide>
      <Talk
        said={<Said page={page} view={view} />}
        offers={!isAsking && view.offers.length > 0 && <Ideas page={page} ideas={view.offers} />}
        box={!isAsking && <Box page={page} view={view} />}
      />
    </Page>
  );
}
