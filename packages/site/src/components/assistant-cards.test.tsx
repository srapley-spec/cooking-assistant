import { render } from 'preact-render-to-string';
import { expect, test } from 'vitest';
import { AssistantCard } from './assistant-card.tsx';
import type { Exchange } from './assistant-reply.tsx';
import { HandOffCard, type VoiceAssistant } from './hand-off-card.tsx';
import { Hearts } from './hearts.tsx';
import { ProposalList, type ProposalView } from './proposal.tsx';

const nothing = () => undefined;

const assistantCard = (exchange: Exchange) =>
  render(
    <AssistantCard
      title="Ask for a change"
      placeholder="For example"
      has="It already has the recipes."
      text="Less salt"
      setText={nothing}
      canSend
      send={nothing}
      again={nothing}
      exchange={exchange}
    />,
  );

test('a failed request keeps the words, says what went wrong and can be sent again', () => {
  const card = assistantCard({ state: 'failed', problem: 'Can’t reach the app.' });
  expect(card).toContain('Less salt</textarea>');
  expect(card).toContain('Can’t reach the app.');
  expect(card).toContain('Send');
});

test('only an example reply is called one', () => {
  const answered = { state: 'answered', asked: 'Less salt', reply: 'Two changes.' } as const;
  expect(assistantCard({ ...answered, example: true })).toContain('This is an example reply');
  expect(assistantCard({ ...answered, example: false })).not.toContain('example reply');
});

const proposal = (over: Partial<ProposalView>): ProposalView => ({
  id: 'p1',
  title: 'Example roast',
  before: 'Take out at 48°C',
  after: 'Take out at 45°C',
  reason: 'It rose while resting.',
  status: 'waiting',
  example: false,
  from: 'app',
  cautions: [],
  saidBy: null,
  ...over,
});

const list = (...proposals: ProposalView[]) =>
  render(
    <ProposalList
      proposals={proposals}
      empty="Nothing yet"
      accept={nothing}
      reject={nothing}
      saving={false}
    />,
  );

test('only a waiting proposal can be decided', () => {
  expect(list(proposal({}))).toContain('Accept: Example roast');
  for (const status of ['accepted', 'rejected', 'out-of-date'] as const) {
    expect(list(proposal({ status }))).not.toContain('<button');
  }
});

test('it counts what is left to review', () => {
  const accepted = proposal({ id: 'p2', status: 'accepted' });
  expect(list(proposal({}), accepted)).toContain('1 change to review');
  expect(list(accepted)).toContain('All reviewed');
  expect(list()).toContain('Nothing yet');
});

test('something added has no before, and something taken away says so', () => {
  expect(list(proposal({ before: null }))).not.toContain('<del>');
  expect(list(proposal({ after: null }))).toContain('Removed');
});

const handOff = (away: VoiceAssistant | null) =>
  render(
    <HandOffCard
      title="Talk to your assistant, by voice"
      has="this plan."
      comesBackTo="this screen."
      say="What should I do next?"
      assistants={[{ id: 'one', name: 'Example' }]}
      open={nothing}
      away={away}
      back={nothing}
      problem={null}
    />,
  );

test('the words to say are shown before and after leaving', () => {
  expect(handOff(null)).toContain('What should I do next?');
  expect(handOff(null)).toContain('Open Example');
  const away = handOff({ id: 'one', name: 'Example' });
  expect(away).toContain('Now in Example');
  expect(away).toContain('What should I do next?');
});

test('a heart says whose it is and whether it is on', () => {
  const hearts = [
    { by: 'one', name: 'One', face: 'hooded' as const, initial: 'O', on: true },
    { by: 'two', name: 'Two', face: null, initial: 'T', on: false },
  ];
  const drawn = render(
    <Hearts of="Example roast" hearts={hearts} toggle={nothing} disabled={false} />,
  );
  expect(drawn).toMatch(/aria-pressed="true" aria-label="One loves it"/);
  expect(drawn).toMatch(/aria-pressed="false" aria-label="Two loves it"/);
  expect(drawn.match(/<img/g)).toHaveLength(1);
  expect(drawn).toContain('>T<');
  expect(drawn.match(/aria-pressed="true"/g)).toHaveLength(1);
});
