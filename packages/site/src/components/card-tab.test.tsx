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
  expect(card).toContain('<span class="tab">Pudding</span>');
  expect(card).toContain('tabbed tabbed--butter');
});

test('a card with no tab is drawn as before', () => {
  const card = render(<Card>Example crumble</Card>);
  expect(card).not.toContain('class="tab"');
  expect(card).not.toContain('tabbed');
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
  expect(row).toContain('<span class="tab">In 10 minutes</span>');
  expect(row).toContain('card--plain');
  expect(row).toContain('Take the example carrots out');
});

test('the timer that needs somebody next is the marked card, with the accent on its tab', () => {
  const row = timerRow({ next: true, away: '5 minutes ago' });
  expect(row).toContain('card--now');
  expect(row).toContain('tabbed--accent');
});

test('a timer with nothing to say about when has no tab', () => {
  expect(timerRow({ away: '' })).not.toContain('class="tab"');
});
