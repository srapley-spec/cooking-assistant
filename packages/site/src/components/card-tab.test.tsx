import { render } from 'preact-render-to-string';
import { expect, test } from 'vitest';
import { Card } from './card.tsx';
import { TimerRow, type TimerRowView } from './timer-row.tsx';

const nothing = () => undefined;

test('a card with a tab shows the word on the tab and takes its colour', () => {
  const card = render(
    <Card tab="Pudding" tabTone="butter">
      Example crumble
    </Card>,
  );
  expect(card).toContain('<p class="card__tab">Pudding</p>');
  expect(card).toContain('card--tabbed card--tab-butter');
});

test('a card with no tab is drawn as before', () => {
  const card = render(<Card>Example crumble</Card>);
  expect(card).not.toContain('card__tab');
  expect(card).not.toContain('card--tabbed');
});

const timer = (over: Partial<TimerRowView>): TimerRowView => ({
  id: 't1',
  clock: '14:47',
  away: 'In 10 minutes',
  text: 'Take the example carrots out',
  detail: 'Example roast.',
  tags: ['Clock'],
  flags: [],
  next: false,
  ...over,
});

const timerRow = (over: Partial<TimerRowView>) =>
  render(
    <TimerRow row={timer(over)} open={false} onToggle={nothing}>
      steps
    </TimerRow>,
  );

test('a timer is a card of its own, with how far off it is on the tab', () => {
  const row = timerRow({});
  expect(row).toContain('<p class="card__tab">In 10 minutes</p>');
  expect(row).toContain('card--plain');
  expect(row).toContain('Take the example carrots out');
});

test('the timer that needs somebody next is the marked card, with the accent on its tab', () => {
  const row = timerRow({ next: true, away: '5 minutes ago' });
  expect(row).toContain('card--now');
  expect(row).toContain('card--tab-accent');
});

test('a timer with nothing to say about when has no tab', () => {
  expect(timerRow({ away: '' })).not.toContain('card__tab');
});
